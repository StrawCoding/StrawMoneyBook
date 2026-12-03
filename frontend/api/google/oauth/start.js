import {
  getHeader,
  GOOGLE_WEB_OAUTH_CALLBACK_URI,
  isWebOAuthRequest,
  hasUntrustedWebCodeRequestHeader,
  requestWebOAuthStateService,
  setWebOAuthStateCookie,
  shouldUseCredentialedWebCors,
} from './web-session.js'

function resolveAllowedOrigin(origin) {
  const value = String(origin ?? '').trim()
  if (value === 'https://strawmb.com' || value === 'https://www.strawmb.com') return value
  try {
    const parsed = new URL(value)
    if (parsed.protocol === 'https:'
      && (parsed.hostname === 'strawmb.com' || parsed.hostname.endsWith('.strawmb.com'))) {
      return value
    }
  } catch {
    // Invalid Origin is not reflected.
  }
  return ''
}

function setCorsHeaders(req, res) {
  const origin = resolveAllowedOrigin(getHeader(req, 'origin'))
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    if (shouldUseCredentialedWebCors(req)) res.setHeader('Access-Control-Allow-Credentials', 'true')
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Cache-Control', 'no-store')
}

function sendJson(req, res, status, payload) {
  setCorsHeaders(req, res)
  res.status(status).json(payload)
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCorsHeaders(req, res)
    res.status(204).end()
    return
  }
  if (req.method !== 'POST') {
    sendJson(req, res, 405, { error: 'method_not_allowed', message: 'Method not allowed' })
    return
  }
  if (hasUntrustedWebCodeRequestHeader(req) || !isWebOAuthRequest(req)) {
    sendJson(req, res, 401, { error: 'unauthorized_client', message: 'invalid web OAuth origin' })
    return
  }

  try {
    const stateResult = await requestWebOAuthStateService('issue')
    const state = String(stateResult.state ?? '').trim()
    const expiresAt = Date.parse(String(stateResult.expiresAt ?? ''))
    const maxAgeSeconds = Math.ceil((expiresAt - Date.now()) / 1000)
    if (!state || !Number.isFinite(expiresAt) || maxAgeSeconds <= 0) {
      throw new Error('Invalid OAuth state response')
    }
    setWebOAuthStateCookie(res, state, maxAgeSeconds)
    sendJson(req, res, 200, {
      state,
      redirectUri: GOOGLE_WEB_OAUTH_CALLBACK_URI,
      expiresAt: new Date(expiresAt).toISOString(),
    })
  } catch {
    sendJson(req, res, 503, { error: 'oauth_state_unavailable', message: 'Google authorization is temporarily unavailable' })
  }
}
