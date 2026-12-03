import { timingSafeEqual } from 'node:crypto'
import {
  clearWebOAuthStateCookie,
  GOOGLE_WEB_OAUTH_CALLBACK_URI,
  GOOGLE_WEB_OAUTH_RETURN_URL,
  readCookie,
  requestWebOAuthStateService,
  setWebRefreshCookie,
  GOOGLE_WEB_OAUTH_STATE_COOKIE,
} from './web-session.js'

const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const TOKEN_TIMEOUT_MS = 15_000

function secureEquals(left, right) {
  const leftBytes = Buffer.from(String(left ?? ''), 'utf8')
  const rightBytes = Buffer.from(String(right ?? ''), 'utf8')
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes)
}

function sendError(res, status, error, message) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.status(status).json({ error, message })
}

function redirectResult(res, result) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Location', `${GOOGLE_WEB_OAUTH_RETURN_URL}?google_oauth=${encodeURIComponent(result)}`)
  res.status(302).end()
}

function getGoogleOAuthEnv() {
  const clientId = String(process.env.GOOGLE_OAUTH_CLIENT_ID ?? '').trim()
    || String(process.env.GOOGLE_AUTH_WEB_CLIENT_ID ?? '').trim()
  const rawClientSecret = String(process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim()
  return {
    clientId,
    clientSecret: /\.apps\.googleusercontent\.com$/i.test(rawClientSecret) ? '' : rawClientSecret,
  }
}

async function exchangeCode(code) {
  const { clientId, clientSecret } = getGoogleOAuthEnv()
  if (!clientId || !clientSecret) return { error: 'missing_google_oauth_env' }

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: GOOGLE_WEB_OAUTH_CALLBACK_URI,
  })
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timeout = controller ? setTimeout(() => controller.abort(), TOKEN_TIMEOUT_MS) : null
  try {
    const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
      ...(controller ? { signal: controller.signal } : {}),
    })
    const rawText = await response.text()
    let payload = {}
    try {
      payload = rawText ? JSON.parse(rawText) : {}
    } catch {
      return { error: 'invalid_google_token_response' }
    }
    if (!response.ok) return { error: 'google_token_exchange_failed' }
    const refreshToken = String(payload.refresh_token ?? '').trim()
    if (!refreshToken) return { error: 'missing_refresh_token' }
    return { refreshToken }
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    sendError(res, 405, 'method_not_allowed', 'Method not allowed')
    return
  }

  const callbackUrl = new URL(String(req.url ?? '/api/google/oauth/callback'), GOOGLE_WEB_OAUTH_CALLBACK_URI)
  const state = String(callbackUrl.searchParams.get('state') ?? '').trim()
  const expectedState = readCookie(req, GOOGLE_WEB_OAUTH_STATE_COOKIE)
  clearWebOAuthStateCookie(res)
  if (!state || !expectedState || !secureEquals(state, expectedState)) {
    sendError(res, 400, 'invalid_oauth_state', 'Google authorization state is missing or invalid')
    return
  }
  try {
    await requestWebOAuthStateService('consume', state)
  } catch {
    sendError(res, 400, 'invalid_oauth_state', 'Google authorization state is missing, expired, or already used')
    return
  }

  const providerError = String(callbackUrl.searchParams.get('error') ?? '').trim()
  if (providerError) {
    redirectResult(res, providerError === 'access_denied' ? 'denied' : 'failed')
    return
  }
  const code = String(callbackUrl.searchParams.get('code') ?? '').trim()
  if (!code) {
    redirectResult(res, 'failed')
    return
  }

  try {
    const result = await exchangeCode(code)
    if (result.error) {
      sendError(res, result.error === 'missing_google_oauth_env' ? 503 : 502, result.error, 'Google authorization could not be completed')
      return
    }
    setWebRefreshCookie(res, result.refreshToken)
    redirectResult(res, 'connected')
  } catch {
    sendError(res, 502, 'google_token_exchange_failed', 'Google authorization could not be completed')
  }
}
