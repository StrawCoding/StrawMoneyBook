import {
  getConfiguredGoogleWebClientId,
  getGoogleWebClientIdMissingMessage,
} from '@/services/google/client-id'
import { translateMessage } from '@/ui/services/i18n.service'

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client'
const GOOGLE_OAUTH_DEFAULT_ORIGIN = 'https://api.strawmb.com'
const configuredOAuthApiOrigin = String(import.meta.env.VITE_GOOGLE_OAUTH_API_ORIGIN ?? '').trim()
const normalizedOAuthApiOrigin = (() => {
  try {
    return new URL(configuredOAuthApiOrigin || GOOGLE_OAUTH_DEFAULT_ORIGIN).origin
  } catch {
    return GOOGLE_OAUTH_DEFAULT_ORIGIN
  }
})()
function resolveOAuthEndpoint(configuredUrl, path) {
  const value = String(configuredUrl ?? '').trim()
  if (!value) return `${normalizedOAuthApiOrigin}${path}`
  try {
    return new URL(value, `${normalizedOAuthApiOrigin}/`).toString()
  } catch {
    return `${normalizedOAuthApiOrigin}${path}`
  }
}
const WEB_OAUTH_EXCHANGE_URL = resolveOAuthEndpoint(import.meta.env.VITE_GOOGLE_OAUTH_EXCHANGE_URL, '/api/google/oauth/exchange')
const WEB_OAUTH_REFRESH_URL = resolveOAuthEndpoint(import.meta.env.VITE_GOOGLE_OAUTH_REFRESH_URL, '/api/google/oauth/refresh')
const WEB_OAUTH_START_URL = `${new URL(WEB_OAUTH_REFRESH_URL).origin}/api/google/oauth/start`
const WEB_OAUTH_CALLBACK_URL = `${new URL(WEB_OAUTH_REFRESH_URL).origin}/api/google/oauth/callback`
const WEB_OAUTH_REVOKE_URL = `${new URL(WEB_OAUTH_REFRESH_URL).origin}/api/google/oauth/revoke`
const GOOGLE_DRIVE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/drive.appdata',
].join(' ')
const ACCESS_TOKEN_EXPIRY_SKEW_MS = 60_000

let gisScriptPromise = null
let codeClient = null
let codeClientKey = ''
let authorizationState = ''
let authorizationStateIssuedAt = 0
let cachedAccessToken = ''
let cachedAccessTokenExpiresAtMs = 0
let cachedProfile = { email: '', name: '', imageUrl: '' }

function createOAuthError(message, code = 'google_web_oauth_error') {
  const error = new Error(String(message ?? '').trim() || 'Google web authorization failed')
  error.code = code
  return error
}

function isWebRuntime() {
  return typeof window !== 'undefined' && window.location?.protocol !== 'capacitor:'
}

function getGoogleOAuthApi() {
  return globalThis.google?.accounts?.oauth2 ?? null
}

function loadGoogleIdentityScript() {
  if (!isWebRuntime()) return Promise.reject(createOAuthError(translateMessage('common.web_gis_browser_only', 'Web GIS 僅支援瀏覽器環境'), 'google_web_oauth_browser_only'))
  if (getGoogleOAuthApi()) return Promise.resolve()
  if (gisScriptPromise) return gisScriptPromise

  gisScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`)
    if (existing) {
      existing.addEventListener('load', resolve, { once: true })
      existing.addEventListener('error', () => reject(createOAuthError(translateMessage('common.gis_load_failed', 'Google Identity Services 載入失敗'), 'google_gis_load_failed')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = GIS_SCRIPT_URL
    script.async = true
    script.defer = true
    script.onload = resolve
    script.onerror = () => reject(createOAuthError(translateMessage('common.gis_load_failed', 'Google Identity Services 載入失敗'), 'google_gis_load_failed'))
    document.head.appendChild(script)
  }).then(() => {
    if (!getGoogleOAuthApi()) throw createOAuthError(translateMessage('leftover.google.gis_not_ready', 'Google Identity Services 尚未就緒'), 'google_gis_not_ready')
  }).catch((error) => {
    gisScriptPromise = null
    throw error
  })
  return gisScriptPromise
}

function ensureCodeClient(loginHint = '', state = authorizationState) {
  const normalizedHint = String(loginHint ?? '').trim()
  const normalizedState = String(state ?? '').trim()
  const key = `${normalizedHint}\0${normalizedState}`
  if (codeClient && codeClientKey === key) return codeClient
  const clientId = getConfiguredGoogleWebClientId()
  if (!clientId) throw createOAuthError(getGoogleWebClientIdMissingMessage(), 'google_client_id_missing')
  const oauth2 = getGoogleOAuthApi()
  if (!oauth2?.initCodeClient) throw createOAuthError(translateMessage('leftover.google.gis_not_ready', 'Google Identity Services 尚未就緒'), 'google_gis_not_ready')
  if (!normalizedState) throw createOAuthError(translateMessage('settings_auto_backup.error.google_web_oauth_failed', 'Google Drive 連線失敗，請重試'), 'google_web_oauth_state_missing')

  codeClient = oauth2.initCodeClient({
    client_id: clientId,
    scope: GOOGLE_DRIVE_SCOPES,
    ux_mode: 'redirect',
    redirect_uri: WEB_OAUTH_CALLBACK_URL,
    state: normalizedState,
    login_hint: normalizedHint || undefined,
    select_account: !normalizedHint,
    include_granted_scopes: true,
    error_callback: (error) => {
      console.error('[google-web-oauth] redirect authorization failed', String(error?.type ?? 'unknown'))
    },
  })
  codeClientKey = key
  return codeClient
}

export async function prepareGoogleWebOAuth() {
  if (!isWebRuntime()) return false
  await loadGoogleIdentityScript()
  const payload = await postWebOAuth(WEB_OAUTH_START_URL)
  authorizationState = String(payload?.state ?? '').trim()
  if (!authorizationState) throw createOAuthError(translateMessage('settings_auto_backup.error.google_web_oauth_failed', 'Google Drive 連線失敗，請重試'), 'google_web_oauth_state_missing')
  authorizationStateIssuedAt = Date.now()
  codeClient = null
  codeClientKey = ''
  ensureCodeClient()
  return true
}

function requestAuthorizationRedirect(preferredEmail = '') {
  if (!authorizationState || Date.now() - authorizationStateIssuedAt > 9 * 60 * 1000) {
    throw createOAuthError(translateMessage('settings_auto_backup.error.google_web_oauth_state_expired', '授權工作階段已逾期，請重新整理頁面後再試'), 'google_web_oauth_state_expired')
  }
  const client = ensureCodeClient(preferredEmail)
  authorizationState = ''
  authorizationStateIssuedAt = 0
  client.requestCode()
}

async function postWebOAuth(url, body = {}) {
  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XmlHttpRequest',
      },
      body: JSON.stringify(body),
    })
  } catch (error) {
    throw createOAuthError(`${translateMessage('settings_auto_backup.error.google_web_oauth_failed', 'Google Drive 連線失敗，請重試')}：${String(error?.message ?? error)}`, 'google_web_oauth_network_error')
  }

  const text = await response.text()
  let payload = {}
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      throw createOAuthError(translateMessage('settings_auto_backup.error.google_web_oauth_failed', 'Google Drive 連線失敗，請重試'), 'google_web_oauth_invalid_response')
    }
  }
  if (!response.ok) {
    const error = createOAuthError(
      String(payload?.message ?? payload?.error_description ?? payload?.error ?? `HTTP ${response.status}`),
      String(payload?.errorNumber ?? 'google_web_oauth_request_failed'),
    )
    error.status = response.status
    throw error
  }
  return payload
}

function normalizeProfile(raw = {}) {
  return {
    email: String(raw?.email ?? '').trim(),
    name: String(raw?.name ?? '').trim(),
    imageUrl: String(raw?.imageUrl ?? raw?.picture ?? '').trim(),
  }
}

function rememberWebToken(payload = {}) {
  cachedAccessToken = String(payload.accessToken ?? '').trim()
  const expiresIn = Math.max(0, Number(payload.expiresIn ?? 0) || 0)
  cachedAccessTokenExpiresAtMs = expiresIn ? Date.now() + expiresIn * 1000 : 0
  cachedProfile = normalizeProfile(payload.profile)
  return cachedAccessToken
}

export async function connectGoogleWebBackup(preferredEmail = '') {
  if (!isWebRuntime()) throw createOAuthError(translateMessage('common.web_gis_browser_only', 'Web GIS 僅支援瀏覽器環境'), 'google_web_oauth_browser_only')
  requestAuthorizationRedirect(preferredEmail)
  // Redirect UX unloads this document; keep the existing connect UI pending until navigation.
  return new Promise(() => {})
}

export async function getGoogleWebDriveAccessToken({ interactive = false, preferredEmail = '' } = {}) {
  if (cachedAccessToken && Date.now() + ACCESS_TOKEN_EXPIRY_SKEW_MS < cachedAccessTokenExpiresAtMs) {
    return cachedAccessToken
  }
  try {
    const payload = await postWebOAuth(WEB_OAUTH_REFRESH_URL)
    const accessToken = rememberWebToken(payload)
    if (!accessToken) throw createOAuthError(translateMessage('settings_auto_backup.error.google_web_oauth_failed', 'Google Drive 連線失敗，請重試'), 'google_web_oauth_missing_access_token')
    return accessToken
  } catch (error) {
    const code = String(error?.code ?? '')
    const requiresReauth = code === 'GOOGLE_REFRESH_003'
      || (code === 'GOOGLE_REFRESH_005' && /invalid_grant/i.test(String(error?.message ?? '')))
    if (!requiresReauth) throw error

    cachedAccessToken = ''
    cachedAccessTokenExpiresAtMs = 0
    if (!interactive) {
      throw createOAuthError(translateMessage('settings_auto_backup.error.google_web_oauth_reauth', 'Google 需要重新授權，請在自動備份頁重新連線。'), 'GOOGLE_REAUTH_REQUIRED')
    }
    const signed = await connectGoogleWebBackup(preferredEmail)
    return signed.accessToken
  }
}

export async function getGoogleWebOAuthProfile() {
  const accessToken = await getGoogleWebDriveAccessToken({ interactive: false })
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw createOAuthError(translateMessage('settings_auto_backup.error.google_web_oauth_failed', 'Google Drive 連線失敗，請重試'), 'google_web_oauth_profile_failed')
  }
  cachedProfile = normalizeProfile(await response.json())
  return { ...cachedProfile }
}

export function consumeGoogleWebOAuthRedirectResult() {
  if (!isWebRuntime()) return ''
  const hash = String(window.location.hash ?? '')
  const separator = hash.indexOf('?')
  if (separator < 0) return ''
  const route = hash.slice(0, separator)
  const query = new URLSearchParams(hash.slice(separator + 1))
  const result = String(query.get('google_oauth') ?? '').trim()
  if (!result) return ''
  query.delete('google_oauth')
  const nextQuery = query.toString()
  const nextHash = `${route}${nextQuery ? `?${nextQuery}` : ''}`
  if (typeof window.history?.replaceState === 'function') {
    const basePath = `${window.location.pathname ?? ''}${window.location.search ?? ''}`
    window.history.replaceState(window.history.state ?? null, '', `${basePath}${nextHash}`)
  }
  return result
}

export function getCachedGoogleWebProfile() {
  return { ...cachedProfile }
}

export async function disconnectGoogleWebBackup() {
  try {
    await postWebOAuth(WEB_OAUTH_REVOKE_URL)
  } finally {
    cachedAccessToken = ''
    cachedAccessTokenExpiresAtMs = 0
    cachedProfile = { email: '', name: '', imageUrl: '' }
  }
}
