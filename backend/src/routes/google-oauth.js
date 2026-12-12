import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto'
import { methodGuard, sendJson } from '../collab/http.js'
import { consumeAuthNonce, createAuthNonce } from '../collab/store.js'

const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const GOOGLE_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke'
const GOOGLE_TOKEN_REQUEST_TIMEOUT_MS = 15 * 1000
const GOOGLE_OAUTH_CLIENT_SHARED_KEY = String(process.env.GOOGLE_OAUTH_CLIENT_SHARED_KEY ?? '').trim()
const GOOGLE_WEB_REFRESH_COOKIE = 'smb_google_web_refresh'
const GOOGLE_WEB_OAUTH_STATE_COOKIE = 'smb_google_web_oauth_state'
const GOOGLE_WEB_OAUTH_STATE_PROVIDER = 'google_web_oauth'
const GOOGLE_WEB_OAUTH_STATE_PURPOSE = 'redirect'
const GOOGLE_WEB_COOKIE_PATH = '/api/google/oauth'
const GOOGLE_WEB_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365
const GOOGLE_WEB_OAUTH_STATE_MAX_AGE_SEC = 10 * 60
const GOOGLE_WEB_OAUTH_CALLBACK_URI = String(process.env.GOOGLE_WEB_OAUTH_CALLBACK_URI ?? '').trim()
  || 'https://api.strawmb.com/api/google/oauth/callback'
const GOOGLE_WEB_OAUTH_RETURN_URL = 'https://www.strawmb.com/app/#/settings/auto-backup'
const GOOGLE_WEB_ORIGINS = new Set(['https://strawmb.com', 'https://www.strawmb.com'])

const EXCHANGE_ERROR_NUMBER = Object.freeze({
  METHOD_NOT_ALLOWED: 'GOOGLE_EXCHANGE_001',
  UNAUTHORIZED_CLIENT: 'GOOGLE_EXCHANGE_002',
  MISSING_SERVER_AUTH_CODE: 'GOOGLE_EXCHANGE_003',
  MISSING_GOOGLE_OAUTH_ENV: 'GOOGLE_EXCHANGE_004',
  TOKEN_EXCHANGE_FAILED: 'GOOGLE_EXCHANGE_005',
  MISSING_ACCESS_TOKEN: 'GOOGLE_EXCHANGE_006',
  EXCHANGE_REQUEST_FAILED: 'GOOGLE_EXCHANGE_007',
})

const REFRESH_ERROR_NUMBER = Object.freeze({
  METHOD_NOT_ALLOWED: 'GOOGLE_REFRESH_001',
  UNAUTHORIZED_CLIENT: 'GOOGLE_REFRESH_002',
  MISSING_REFRESH_TOKEN: 'GOOGLE_REFRESH_003',
  MISSING_GOOGLE_OAUTH_ENV: 'GOOGLE_REFRESH_004',
  TOKEN_REFRESH_FAILED: 'GOOGLE_REFRESH_005',
  MISSING_ACCESS_TOKEN: 'GOOGLE_REFRESH_006',
  REFRESH_REQUEST_FAILED: 'GOOGLE_REFRESH_007',
})

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body)
    } catch {
      return {}
    }
  }
  return {}
}

function secureEquals(left, right) {
  const leftBytes = Buffer.from(String(left ?? ''), 'utf8')
  const rightBytes = Buffer.from(String(right ?? ''), 'utf8')
  if (leftBytes.length !== rightBytes.length) return false
  return timingSafeEqual(leftBytes, rightBytes)
}

function getHeader(req, name) {
  return String(req?.headers?.[name.toLowerCase()] ?? req?.headers?.[name] ?? '').trim()
}

function isTrustedWebOrigin(req) {
  return GOOGLE_WEB_ORIGINS.has(getHeader(req, 'origin'))
}

function hasWebCodeRequestHeader(req) {
  return getHeader(req, 'x-requested-with').toLowerCase() === 'xmlhttprequest'
}

function isWebOAuthRequest(req) {
  return isTrustedWebOrigin(req) && hasWebCodeRequestHeader(req)
}

function hasUntrustedWebCodeRequestHeader(req) {
  return Boolean(getHeader(req, 'x-requested-with')) && !isTrustedWebOrigin(req)
}

function getRefreshCookieKey() {
  const { clientSecret } = getGoogleOAuthEnv()
  if (!clientSecret) return null
  return createHash('sha256')
    .update('strawmb-google-web-refresh-cookie-v1\0')
    .update(clientSecret)
    .digest()
}

function encryptRefreshToken(token) {
  const key = getRefreshCookieKey()
  if (!key) throw new Error('Google OAuth cookie encryption is unavailable')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(String(token), 'utf8'), cipher.final()])
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`
}

function decryptRefreshToken(value) {
  const [version, ivText, tagText, ciphertextText] = String(value ?? '').split('.')
  if (version !== 'v1' || !ivText || !tagText || !ciphertextText) return ''
  const key = getRefreshCookieKey()
  if (!key) return ''
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'))
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'))
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextText, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    return ''
  }
}

function readCookie(req, name) {
  const raw = getHeader(req, 'cookie')
  for (const item of raw.split(';')) {
    const separator = item.indexOf('=')
    if (separator < 0 || item.slice(0, separator).trim() !== name) continue
    try {
      return decodeURIComponent(item.slice(separator + 1).trim())
    } catch {
      return ''
    }
  }
  return ''
}

function appendSetCookie(res, cookie) {
  const current = res.getHeader?.('Set-Cookie') ?? res.getHeader?.('set-cookie')
  if (current == null) {
    res.setHeader('Set-Cookie', cookie)
    return
  }
  const cookies = Array.isArray(current) ? current : [current]
  res.setHeader('Set-Cookie', [...cookies, cookie])
}

function setWebRefreshCookie(res, refreshToken) {
  const encoded = encodeURIComponent(encryptRefreshToken(refreshToken))
  const secure = isProductionRuntime() ? '; Secure' : ''
  appendSetCookie(
    res,
    `${GOOGLE_WEB_REFRESH_COOKIE}=${encoded}; Max-Age=${GOOGLE_WEB_COOKIE_MAX_AGE_SEC}; Path=${GOOGLE_WEB_COOKIE_PATH}; HttpOnly; SameSite=Lax${secure}`,
  )
}

function clearWebRefreshCookie(res) {
  const secure = isProductionRuntime() ? '; Secure' : ''
  appendSetCookie(
    res,
    `${GOOGLE_WEB_REFRESH_COOKIE}=; Max-Age=0; Path=${GOOGLE_WEB_COOKIE_PATH}; HttpOnly; SameSite=Lax${secure}`,
  )
}

function setWebOAuthStateCookie(res, state, maxAgeSeconds = GOOGLE_WEB_OAUTH_STATE_MAX_AGE_SEC) {
  const secure = isProductionRuntime() ? '; Secure' : ''
  appendSetCookie(
    res,
    `${GOOGLE_WEB_OAUTH_STATE_COOKIE}=${encodeURIComponent(state)}; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}; Path=${GOOGLE_WEB_COOKIE_PATH}; HttpOnly; SameSite=Lax${secure}`,
  )
}

function clearWebOAuthStateCookie(res) {
  const secure = isProductionRuntime() ? '; Secure' : ''
  appendSetCookie(
    res,
    `${GOOGLE_WEB_OAUTH_STATE_COOKIE}=; Max-Age=0; Path=${GOOGLE_WEB_COOKIE_PATH}; HttpOnly; SameSite=Lax${secure}`,
  )
}

function sendWebTokenPayload(res, payload) {
  sendJson(res, 200, {
    accessToken: payload.accessToken,
    expiresIn: payload.expiresIn,
    tokenType: payload.tokenType,
    scope: payload.scope,
    profile: payload.profile,
  })
}

function isClientAuthorized(req) {
  if (!GOOGLE_OAUTH_CLIENT_SHARED_KEY) return false
  const provided = String(
    req.headers?.['x-straw-client-key']
      ?? req.headers?.['X-Straw-Client-Key']
      ?? '',
  ).trim()
  return secureEquals(provided, GOOGLE_OAUTH_CLIENT_SHARED_KEY)
}

function isProductionRuntime() {
  return String(process.env.NODE_ENV ?? '').trim().toLowerCase() === 'production'
}

/**
 * ART-SEC-02: production always enforces shared client key (no "optional = open" default).
 * Non-production still enforces when GOOGLE_OAUTH_CLIENT_SHARED_KEY is configured.
 */
function shouldEnforceClientAuth() {
  if (isProductionRuntime()) return true
  return Boolean(GOOGLE_OAUTH_CLIENT_SHARED_KEY)
}

function assertClientAuthOrReject(req, res, errorNumber) {
  if (!shouldEnforceClientAuth()) return true
  if (!GOOGLE_OAUTH_CLIENT_SHARED_KEY) {
    sendError(
      res,
      500,
      'missing_google_oauth_client_shared_key',
      'GOOGLE_OAUTH_CLIENT_SHARED_KEY is not configured on the server',
      errorNumber,
    )
    return false
  }
  if (!isClientAuthorized(req)) {
    sendUnauthorizedClient(res, errorNumber)
    return false
  }
  return true
}

function sendError(res, statusCode, error, message, errorNumber) {
  sendJson(res, statusCode, {
    error,
    message,
    errorNumber,
  })
}

function sendMethodNotAllowed(res, errorNumber) {
  sendError(res, 405, 'method_not_allowed', 'Method not allowed', errorNumber)
}

function sendUnauthorizedClient(res, errorNumber) {
  sendError(res, 401, 'unauthorized_client', 'missing or invalid x-straw-client-key', errorNumber)
}

function sendMissingGoogleEnv(res, errorNumber, missingVars = []) {
  const varList = missingVars.length > 0 ? missingVars.join(', ') : 'GOOGLE_OAUTH_CLIENT_SECRET'
  sendError(
    res,
    500,
    'missing_google_oauth_env',
    `${varList} is not configured on the server`,
    errorNumber,
  )
}

function decodeJwtPayload(token) {
  const raw = String(token ?? '').trim()
  if (!raw) return {}
  const parts = raw.split('.')
  if (parts.length < 2) return {}
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  try {
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'))
  } catch {
    return {}
  }
}

function normalizeTokenPayload(data = {}) {
  const idToken = String(data.id_token ?? '').trim()
  const claims = decodeJwtPayload(idToken)
  return {
    accessToken: String(data.access_token ?? '').trim(),
    refreshToken: String(data.refresh_token ?? '').trim(),
    expiresIn: Number(data.expires_in ?? 0) || 0,
    tokenType: String(data.token_type ?? '').trim(),
    scope: String(data.scope ?? '').trim(),
    idToken,
    profile: {
      email: String(claims.email ?? '').trim(),
      name: String(claims.name ?? '').trim(),
      imageUrl: String(claims.picture ?? '').trim(),
    },
  }
}

async function requestGoogleToken(params) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  let timeoutId = 0
  if (controller) {
    timeoutId = setTimeout(() => {
      controller.abort()
    }, GOOGLE_TOKEN_REQUEST_TIMEOUT_MS)
  }

  try {
    return await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params,
      ...(controller ? { signal: controller.signal } : {}),
    })
  } catch (error) {
    if (controller?.signal?.aborted) {
      throw new Error('Google token endpoint timeout')
    }
    throw error
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }
}

// Heuristic used to detect a common operator mistake: pasting the Google OAuth web
// client_id value into GOOGLE_OAUTH_CLIENT_SECRET. Real Google OAuth web-client
// secrets begin with the "GOCSPX-" prefix and never end with
// ".apps.googleusercontent.com". When the configured secret has the shape of a
// client_id, Google's token endpoint responds with "invalid_client / The provided
// client secret is invalid." which on the client side surfaces as the confusing
// GOOGLE_EXCHANGE_005 (TOKEN_EXCHANGE_FAILED). Treating such a value as missing
// instead lets the request fail fast with the actionable
// MISSING_GOOGLE_OAUTH_ENV error so the operator can fix the env.
function isClientIdShapedSecret(value) {
  return /\.apps\.googleusercontent\.com$/i.test(String(value ?? '').trim())
}

function getGoogleOAuthEnv() {
  // GOOGLE_OAUTH_CLIENT_ID falls back to GOOGLE_AUTH_WEB_CLIENT_ID so operators only
  // need to set the separate var when using a different OAuth 2.0 web client for exchange.
  const clientId = (
    String(process.env.GOOGLE_OAUTH_CLIENT_ID ?? '').trim() ||
    String(process.env.GOOGLE_AUTH_WEB_CLIENT_ID ?? '').trim()
  )
  const rawClientSecret = String(process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim()
  const clientSecretLooksLikeClientId = isClientIdShapedSecret(rawClientSecret)
  return {
    clientId,
    clientSecret: clientSecretLooksLikeClientId ? '' : rawClientSecret,
    clientSecretLooksLikeClientId,
  }
}

function describeMissingOAuthVars({ hasClientId, hasClientSecret, clientSecretLooksLikeClientId }) {
  const missing = []
  if (!hasClientId) missing.push('GOOGLE_AUTH_WEB_CLIENT_ID (or GOOGLE_OAUTH_CLIENT_ID)')
  if (!hasClientSecret) {
    missing.push(
      clientSecretLooksLikeClientId
        ? "GOOGLE_OAUTH_CLIENT_SECRET (current value looks like a Google OAuth client_id ending with '.apps.googleusercontent.com'; paste the OAuth web-client SECRET from Google Cloud Console > APIs & Services > Credentials, which normally starts with 'GOCSPX-')"
        : 'GOOGLE_OAUTH_CLIENT_SECRET',
    )
  }
  return missing
}

function resolveExchangeRedirectUri(body = {}) {
  // Android/iOS server auth code exchange must not send redirect_uri unless the client
  // explicitly passes one. GOOGLE_OAUTH_REDIRECT_URI is intentionally ignored because
  // operators often set it for web OAuth callbacks, which breaks mobile offline exchange
  // with GOOGLE_EXCHANGE_005 (invalid_grant / redirect_uri_mismatch).
  return String(body.redirectUri ?? body.redirect_uri ?? '').trim()
}

async function parseGoogleTokenResponse(response) {
  const rawText = await response.text()
  if (!rawText) return { rawText, json: {} }
  try {
    return { rawText, json: JSON.parse(rawText) }
  } catch {
    return { rawText, json: { raw: rawText } }
  }
}

async function exchangeServerAuthCode(req, res) {
  if (req.method === 'OPTIONS') {
    methodGuard(req, res, ['POST'])
    return
  }
  if (req.method !== 'POST') {
    sendMethodNotAllowed(res, EXCHANGE_ERROR_NUMBER.METHOD_NOT_ALLOWED)
    return
  }
  const webOAuth = isWebOAuthRequest(req)
  if (hasUntrustedWebCodeRequestHeader(req)) {
    sendUnauthorizedClient(res, EXCHANGE_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
    return
  }
  if (!webOAuth && !assertClientAuthOrReject(req, res, EXCHANGE_ERROR_NUMBER.UNAUTHORIZED_CLIENT)) {
    return
  }

  const body = parseBody(req)
  const serverAuthCode = String(body.serverAuthCode ?? body.code ?? '').trim()
  if (!serverAuthCode) {
    sendError(
      res,
      400,
      'missing_server_auth_code',
      'serverAuthCode is required',
      EXCHANGE_ERROR_NUMBER.MISSING_SERVER_AUTH_CODE,
    )
    return
  }

  const { clientId, clientSecret, clientSecretLooksLikeClientId } = getGoogleOAuthEnv()
  if (!clientId || !clientSecret) {
    const missing = describeMissingOAuthVars({
      hasClientId: Boolean(clientId),
      hasClientSecret: Boolean(clientSecret),
      clientSecretLooksLikeClientId,
    })
    sendMissingGoogleEnv(res, EXCHANGE_ERROR_NUMBER.MISSING_GOOGLE_OAUTH_ENV, missing)
    return
  }

  const params = new URLSearchParams()
  params.set('code', serverAuthCode)
  params.set('client_id', clientId)
  params.set('client_secret', clientSecret)
  params.set('grant_type', 'authorization_code')
  const redirectUri = resolveExchangeRedirectUri(body)
  if (webOAuth && (!isTrustedWebOrigin(req) || redirectUri !== getHeader(req, 'origin'))) {
    sendError(res, 400, 'invalid_redirect_uri', 'redirectUri must match the verified web origin', EXCHANGE_ERROR_NUMBER.MISSING_SERVER_AUTH_CODE)
    return
  }
  if (redirectUri) params.set('redirect_uri', redirectUri)

  try {
    const response = await requestGoogleToken(params)
    const { rawText, json } = await parseGoogleTokenResponse(response)
    if (!response.ok) {
      sendError(
        res,
        response.status,
        'google_token_exchange_failed',
        String(json.error_description ?? json.error ?? rawText ?? 'Google token exchange failed'),
        EXCHANGE_ERROR_NUMBER.TOKEN_EXCHANGE_FAILED,
      )
      return
    }

    const payload = normalizeTokenPayload(json)
    if (!payload.accessToken) {
      sendError(res, 502, 'missing_access_token', 'Google did not return access_token', EXCHANGE_ERROR_NUMBER.MISSING_ACCESS_TOKEN)
      return
    }
    if (webOAuth) {
      if (!payload.refreshToken) {
        sendError(res, 502, 'missing_refresh_token', 'Google did not return a refresh token; reconnect with consent', EXCHANGE_ERROR_NUMBER.MISSING_ACCESS_TOKEN)
        return
      }
      setWebRefreshCookie(res, payload.refreshToken)
      sendWebTokenPayload(res, payload)
      return
    }
    sendJson(res, 200, payload)
  } catch (error) {
    sendError(
      res,
      500,
      'google_exchange_request_failed',
      String(error?.message ?? error ?? 'Unknown error'),
      EXCHANGE_ERROR_NUMBER.EXCHANGE_REQUEST_FAILED,
    )
  }
}

async function refreshAccessToken(req, res) {
  if (req.method === 'OPTIONS') {
    methodGuard(req, res, ['POST'])
    return
  }
  if (req.method !== 'POST') {
    sendMethodNotAllowed(res, REFRESH_ERROR_NUMBER.METHOD_NOT_ALLOWED)
    return
  }
  const webOAuth = isWebOAuthRequest(req)
  if (hasUntrustedWebCodeRequestHeader(req)) {
    sendUnauthorizedClient(res, REFRESH_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
    return
  }
  if (!webOAuth && !assertClientAuthOrReject(req, res, REFRESH_ERROR_NUMBER.UNAUTHORIZED_CLIENT)) {
    return
  }

  const body = parseBody(req)
  const refreshToken = webOAuth
    ? decryptRefreshToken(readCookie(req, GOOGLE_WEB_REFRESH_COOKIE))
    : String(body.refreshToken ?? body.refresh_token ?? '').trim()
  if (!refreshToken) {
    sendError(res, webOAuth ? 401 : 400, 'missing_refresh_token', 'Google session is missing or expired; reconnect Google', REFRESH_ERROR_NUMBER.MISSING_REFRESH_TOKEN)
    return
  }

  const { clientId, clientSecret, clientSecretLooksLikeClientId } = getGoogleOAuthEnv()
  if (!clientId || !clientSecret) {
    const missing = describeMissingOAuthVars({
      hasClientId: Boolean(clientId),
      hasClientSecret: Boolean(clientSecret),
      clientSecretLooksLikeClientId,
    })
    sendMissingGoogleEnv(res, REFRESH_ERROR_NUMBER.MISSING_GOOGLE_OAUTH_ENV, missing)
    return
  }

  const params = new URLSearchParams()
  params.set('client_id', clientId)
  params.set('client_secret', clientSecret)
  params.set('grant_type', 'refresh_token')
  params.set('refresh_token', refreshToken)

  try {
    const response = await requestGoogleToken(params)
    const { rawText, json } = await parseGoogleTokenResponse(response)
    if (!response.ok) {
      if (webOAuth && String(json.error ?? '').trim() === 'invalid_grant') {
        clearWebRefreshCookie(res)
      }
      sendError(
        res,
        response.status,
        'google_token_refresh_failed',
        String(json.error_description ?? json.error ?? rawText ?? 'Google token refresh failed'),
        REFRESH_ERROR_NUMBER.TOKEN_REFRESH_FAILED,
      )
      return
    }

    const payload = normalizeTokenPayload(json)
    if (!payload.accessToken) {
      sendError(res, 502, 'missing_access_token', 'Google did not return access_token', REFRESH_ERROR_NUMBER.MISSING_ACCESS_TOKEN)
      return
    }
    if (webOAuth) {
      if (payload.refreshToken) setWebRefreshCookie(res, payload.refreshToken)
      sendWebTokenPayload(res, payload)
      return
    }
    sendJson(res, 200, {
      ...payload,
      refreshToken: payload.refreshToken || refreshToken,
    })
  } catch (error) {
    sendError(
      res,
      500,
      'google_refresh_request_failed',
      String(error?.message ?? error ?? 'Unknown error'),
      REFRESH_ERROR_NUMBER.REFRESH_REQUEST_FAILED,
    )
  }
}

async function revokeWebGoogleSession(req, res) {
  if (req.method === 'OPTIONS') {
    methodGuard(req, res, ['POST'])
    return
  }
  if (req.method !== 'POST') {
    sendMethodNotAllowed(res, REFRESH_ERROR_NUMBER.METHOD_NOT_ALLOWED)
    return
  }
  if (!isWebOAuthRequest(req)) {
    sendUnauthorizedClient(res, REFRESH_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
    return
  }

  const refreshToken = decryptRefreshToken(readCookie(req, GOOGLE_WEB_REFRESH_COOKIE))
  let revoked = false
  if (refreshToken) {
    try {
      const params = new URLSearchParams({ token: refreshToken })
      const response = await fetch(GOOGLE_REVOKE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params,
      })
      revoked = response.ok
    } catch {
      revoked = false
    }
  }
  clearWebRefreshCookie(res)
  sendJson(res, 200, { disconnected: true, revoked })
}

function redirectWebOAuthResult(res, result) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Location', `${GOOGLE_WEB_OAUTH_RETURN_URL}?google_oauth=${encodeURIComponent(result)}`)
  res.status(302).end()
}

async function startWebOAuthRedirect(req, res) {
  if (req.method === 'OPTIONS') {
    methodGuard(req, res, ['POST'])
    return
  }
  if (req.method !== 'POST') {
    sendMethodNotAllowed(res, EXCHANGE_ERROR_NUMBER.METHOD_NOT_ALLOWED)
    return
  }
  if (hasUntrustedWebCodeRequestHeader(req) || !isWebOAuthRequest(req)) {
    sendUnauthorizedClient(res, EXCHANGE_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
    return
  }

  let stateRecord
  try {
    stateRecord = await createAuthNonce({
      provider: GOOGLE_WEB_OAUTH_STATE_PROVIDER,
      purpose: GOOGLE_WEB_OAUTH_STATE_PURPOSE,
      ttlMs: GOOGLE_WEB_OAUTH_STATE_MAX_AGE_SEC * 1000,
    })
  } catch (dbgErr) {
    console.error('DBG_NONCE_CI', dbgErr && (dbgErr.stack || dbgErr))
    sendError(res, 503, 'oauth_state_unavailable', 'Google authorization is temporarily unavailable', EXCHANGE_ERROR_NUMBER.EXCHANGE_REQUEST_FAILED)
    return
  }
  const state = String(stateRecord?.nonce ?? '')
  const expiresAt = Date.parse(String(stateRecord?.expires_at ?? ''))
  const maxAgeSeconds = Math.ceil((expiresAt - Date.now()) / 1000)
  if (!state || !Number.isFinite(expiresAt) || maxAgeSeconds <= 0) {
    sendError(res, 503, 'oauth_state_unavailable', 'Google authorization is temporarily unavailable', EXCHANGE_ERROR_NUMBER.EXCHANGE_REQUEST_FAILED)
    return
  }
  setWebOAuthStateCookie(res, state, maxAgeSeconds)
  sendJson(res, 200, {
    state,
    redirectUri: GOOGLE_WEB_OAUTH_CALLBACK_URI,
    expiresAt: new Date(expiresAt).toISOString(),
  })
}

async function completeWebOAuthRedirect(req, res) {
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') {
    sendMethodNotAllowed(res, EXCHANGE_ERROR_NUMBER.METHOD_NOT_ALLOWED)
    return
  }
  const callbackUrl = new URL(String(req.url ?? '/'), 'https://api.strawmb.com')
  const state = String(callbackUrl.searchParams.get('state') ?? '').trim()
  const expectedState = readCookie(req, GOOGLE_WEB_OAUTH_STATE_COOKIE)
  if (!state || !expectedState || !secureEquals(state, expectedState)) {
    clearWebOAuthStateCookie(res)
    sendError(res, 400, 'invalid_oauth_state', 'Google authorization state is missing or invalid', EXCHANGE_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
    return
  }
  try {
    await consumeAuthNonce({
      provider: GOOGLE_WEB_OAUTH_STATE_PROVIDER,
      purpose: GOOGLE_WEB_OAUTH_STATE_PURPOSE,
      nonce: state,
    })
  } catch {
    clearWebOAuthStateCookie(res)
    sendError(res, 400, 'invalid_oauth_state', 'Google authorization state is missing, expired, or already used', EXCHANGE_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
    return
  }
  clearWebOAuthStateCookie(res)

  const providerError = String(callbackUrl.searchParams.get('error') ?? '').trim()
  if (providerError) {
    redirectWebOAuthResult(res, providerError === 'access_denied' ? 'denied' : 'failed')
    return
  }
  const code = String(callbackUrl.searchParams.get('code') ?? '').trim()
  if (!code) {
    redirectWebOAuthResult(res, 'failed')
    return
  }

  const { clientId, clientSecret, clientSecretLooksLikeClientId } = getGoogleOAuthEnv()
  if (!clientId || !clientSecret) {
    const missing = describeMissingOAuthVars({
      hasClientId: Boolean(clientId),
      hasClientSecret: Boolean(clientSecret),
      clientSecretLooksLikeClientId,
    })
    sendMissingGoogleEnv(res, EXCHANGE_ERROR_NUMBER.MISSING_GOOGLE_OAUTH_ENV, missing)
    return
  }

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: GOOGLE_WEB_OAUTH_CALLBACK_URI,
  })

  try {
    const response = await requestGoogleToken(params)
    const { rawText, json } = await parseGoogleTokenResponse(response)
    if (!response.ok) {
      sendError(
        res,
        response.status,
        'google_token_exchange_failed',
        String(json.error_description ?? json.error ?? rawText ?? 'Google token exchange failed'),
        EXCHANGE_ERROR_NUMBER.TOKEN_EXCHANGE_FAILED,
      )
      return
    }
    const payload = normalizeTokenPayload(json)
    if (!payload.refreshToken) {
      sendError(res, 502, 'missing_refresh_token', 'Google did not return a refresh token; reconnect with consent', EXCHANGE_ERROR_NUMBER.MISSING_ACCESS_TOKEN)
      return
    }
    setWebRefreshCookie(res, payload.refreshToken)
    redirectWebOAuthResult(res, 'connected')
  } catch (error) {
    sendError(
      res,
      500,
      'google_exchange_request_failed',
      String(error?.message ?? error ?? 'Unknown error'),
      EXCHANGE_ERROR_NUMBER.EXCHANGE_REQUEST_FAILED,
    )
  }
}

async function handleWebOAuthStateService(req, res) {
  if (req.method !== 'POST') {
    sendMethodNotAllowed(res, EXCHANGE_ERROR_NUMBER.METHOD_NOT_ALLOWED)
    return
  }
  const { clientSecret } = getGoogleOAuthEnv()
  const authorization = getHeader(req, 'authorization')
  const providedSecret = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? ''
  if (!clientSecret || !providedSecret || !secureEquals(providedSecret, clientSecret)) {
    sendUnauthorizedClient(res, EXCHANGE_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
    return
  }

  const body = parseBody(req)
  const action = String(body.action ?? '').trim()
  if (action === 'issue') {
    try {
      const nonce = await createAuthNonce({
        provider: GOOGLE_WEB_OAUTH_STATE_PROVIDER,
        purpose: GOOGLE_WEB_OAUTH_STATE_PURPOSE,
        ttlMs: GOOGLE_WEB_OAUTH_STATE_MAX_AGE_SEC * 1000,
      })
      sendJson(res, 200, { state: nonce.nonce, expiresAt: nonce.expires_at })
    } catch {
      sendError(res, 503, 'oauth_state_unavailable', 'Google authorization is temporarily unavailable', EXCHANGE_ERROR_NUMBER.EXCHANGE_REQUEST_FAILED)
    }
    return
  }
  if (action === 'consume') {
    const state = String(body.state ?? '').trim()
    try {
      if (!state) throw new Error('missing state')
      await consumeAuthNonce({
        provider: GOOGLE_WEB_OAUTH_STATE_PROVIDER,
        purpose: GOOGLE_WEB_OAUTH_STATE_PURPOSE,
        nonce: state,
      })
      sendJson(res, 200, { consumed: true })
    } catch {
      sendError(res, 400, 'invalid_oauth_state', 'Google authorization state is missing, expired, or already used', EXCHANGE_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
    }
    return
  }
  sendError(res, 400, 'invalid_request', 'Unsupported OAuth state action', EXCHANGE_ERROR_NUMBER.UNAUTHORIZED_CLIENT)
}

export function resolveGoogleOAuthRoute(method, segments = []) {
  const [kind] = segments
  if (kind === 'start') return { name: 'google_oauth_start', handler: startWebOAuthRedirect }
  if (kind === 'callback') return { name: 'google_oauth_callback', handler: completeWebOAuthRedirect }
  if (kind === 'state-service') return { name: 'google_oauth_state_service', handler: handleWebOAuthStateService }
  if (kind === 'exchange') return { name: 'google_oauth_exchange', handler: exchangeServerAuthCode }
  if (kind === 'refresh') return { name: 'google_oauth_refresh', handler: refreshAccessToken }
  if (kind === 'revoke') return { name: 'google_oauth_revoke', handler: revokeWebGoogleSession }
  return null
}

export default async function googleOAuthHandler(req, res) {
  const pathname = new URL(String(req.url ?? '/'), 'http://localhost').pathname
  const segments = pathname.replace(/^\/api\/google\/oauth\/?/, '').split('/').filter(Boolean)
  const route = resolveGoogleOAuthRoute(req.method, segments)
  if (!route) {
    sendJson(res, 404, {
      error: 'not_found',
      message: 'route not found',
    })
    return
  }
  await route.handler(req, res)
}
