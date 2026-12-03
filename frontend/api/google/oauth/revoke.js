import {
  clearWebRefreshCookie,
  hasUntrustedWebCodeRequestHeader,
  isWebOAuthRequest,
  readWebRefreshToken,
  shouldUseCredentialedWebCors,
} from './web-session.js'

const GOOGLE_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke'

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
  const origin = resolveAllowedOrigin(req?.headers?.origin)
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    if (shouldUseCredentialedWebCors(req)) {
      res.setHeader('Access-Control-Allow-Credentials', 'true')
    }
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

  const refreshToken = readWebRefreshToken(req)
  let revoked = false
  if (refreshToken) {
    try {
      const response = await fetch(GOOGLE_REVOKE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: refreshToken }),
      })
      revoked = response.ok
    } catch {
      revoked = false
    }
  }
  clearWebRefreshCookie(res)
  sendJson(req, res, 200, { disconnected: true, revoked })
}
