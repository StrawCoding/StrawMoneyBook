import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

export const GOOGLE_WEB_REFRESH_COOKIE = 'smb_google_web_refresh'
export const GOOGLE_WEB_OAUTH_STATE_COOKIE = 'smb_google_web_oauth_state'
export const GOOGLE_WEB_OAUTH_CALLBACK_URI = String(process.env.GOOGLE_WEB_OAUTH_CALLBACK_URI ?? '').trim()
  || 'https://api.strawmb.com/api/google/oauth/callback'
const GOOGLE_WEB_OAUTH_STATE_SERVICE_URI = `${new URL(GOOGLE_WEB_OAUTH_CALLBACK_URI).origin}/api/google/oauth/state-service`
export const GOOGLE_WEB_OAUTH_RETURN_URL = 'https://www.strawmb.com/app/#/settings/auto-backup'
const GOOGLE_WEB_COOKIE_PATH = '/api/google/oauth'
const GOOGLE_WEB_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365
const GOOGLE_WEB_OAUTH_STATE_MAX_AGE_SEC = 10 * 60
const GOOGLE_WEB_ORIGINS = new Set(['https://strawmb.com', 'https://www.strawmb.com'])

export async function requestWebOAuthStateService(action, state = '') {
  const clientSecret = String(process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim()
  if (!clientSecret || /\.apps\.googleusercontent\.com$/i.test(clientSecret)) {
    throw new Error('Google OAuth state service is not configured')
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timeout = controller ? setTimeout(() => controller.abort(), 5000) : null
  try {
    const response = await fetch(GOOGLE_WEB_OAUTH_STATE_SERVICE_URI, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${clientSecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action, state }),
      ...(controller ? { signal: controller.signal } : {}),
    })
    let payload = {}
    try {
      payload = await response.json()
    } catch {
      payload = {}
    }
    if (!response.ok) throw new Error('Google OAuth state was rejected')
    return payload
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

export function getHeader(req, name) {
  return String(req?.headers?.[name.toLowerCase()] ?? req?.headers?.[name] ?? '').trim()
}

export function isTrustedWebOrigin(req) {
  return GOOGLE_WEB_ORIGINS.has(getHeader(req, 'origin'))
}

export function isWebOAuthRequest(req) {
  return isTrustedWebOrigin(req)
    && getHeader(req, 'x-requested-with').toLowerCase() === 'xmlhttprequest'
}

export function hasUntrustedWebCodeRequestHeader(req) {
  return Boolean(getHeader(req, 'x-requested-with')) && !isTrustedWebOrigin(req)
}

function getCookieKey() {
  const secret = String(process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim()
  if (!secret || /\.apps\.googleusercontent\.com$/i.test(secret)) return null
  return createHash('sha256')
    .update('strawmb-google-web-refresh-cookie-v1\0')
    .update(secret)
    .digest()
}

export function encryptWebRefreshToken(token) {
  const key = getCookieKey()
  if (!key) throw new Error('Google OAuth cookie encryption is unavailable')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(String(token), 'utf8'), cipher.final()])
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`
}

export function decryptWebRefreshToken(value) {
  const [version, ivText, tagText, ciphertextText] = String(value ?? '').split('.')
  if (version !== 'v1' || !ivText || !tagText || !ciphertextText) return ''
  const key = getCookieKey()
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

export function readWebRefreshToken(req) {
  const cookieHeader = getHeader(req, 'cookie')
  for (const item of cookieHeader.split(';')) {
    const separator = item.indexOf('=')
    if (separator < 0 || item.slice(0, separator).trim() !== GOOGLE_WEB_REFRESH_COOKIE) continue
    try {
      return decryptWebRefreshToken(decodeURIComponent(item.slice(separator + 1).trim()))
    } catch {
      return ''
    }
  }
  return ''
}

export function setWebRefreshCookie(res, token) {
  const value = encodeURIComponent(encryptWebRefreshToken(token))
  const secure = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production'
    ? '; Secure'
    : ''
  appendSetCookie(res, `${GOOGLE_WEB_REFRESH_COOKIE}=${value}; Max-Age=${GOOGLE_WEB_COOKIE_MAX_AGE_SEC}; Path=${GOOGLE_WEB_COOKIE_PATH}; HttpOnly; SameSite=Lax${secure}`)
}

export function clearWebRefreshCookie(res) {
  const secure = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production'
    ? '; Secure'
    : ''
  appendSetCookie(res, `${GOOGLE_WEB_REFRESH_COOKIE}=; Max-Age=0; Path=${GOOGLE_WEB_COOKIE_PATH}; HttpOnly; SameSite=Lax${secure}`)
}

function appendSetCookie(res, cookie) {
  const current = res.getHeader?.('Set-Cookie') ?? res.getHeader?.('set-cookie')
  if (current == null) {
    res.setHeader('Set-Cookie', cookie)
    return
  }
  res.setHeader('Set-Cookie', [...(Array.isArray(current) ? current : [current]), cookie])
}

export function setWebOAuthStateCookie(res, state, maxAgeSeconds = GOOGLE_WEB_OAUTH_STATE_MAX_AGE_SEC) {
  const secure = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production'
    ? '; Secure'
    : ''
  appendSetCookie(
    res,
    `${GOOGLE_WEB_OAUTH_STATE_COOKIE}=${encodeURIComponent(state)}; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}; Path=${GOOGLE_WEB_COOKIE_PATH}; HttpOnly; SameSite=Lax${secure}`,
  )
}

export function clearWebOAuthStateCookie(res) {
  const secure = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production'
    ? '; Secure'
    : ''
  appendSetCookie(
    res,
    `${GOOGLE_WEB_OAUTH_STATE_COOKIE}=; Max-Age=0; Path=${GOOGLE_WEB_COOKIE_PATH}; HttpOnly; SameSite=Lax${secure}`,
  )
}

export function readCookie(req, name) {
  for (const item of getHeader(req, 'cookie').split(';')) {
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

export function sendWebTokenPayload(res, sendJson, payload) {
  sendJson(res, 200, {
    accessToken: payload.accessToken,
    expiresIn: payload.expiresIn,
    tokenType: payload.tokenType,
    scope: payload.scope,
    profile: payload.profile,
  })
}

export function shouldUseCredentialedWebCors(req) {
  if (isWebOAuthRequest(req)) return true
  const origin = getHeader(req, 'origin')
  const requestedHeaders = getHeader(req, 'access-control-request-headers')
    .split(',')
    .map((header) => header.trim().toLowerCase())
  return GOOGLE_WEB_ORIGINS.has(origin) && requestedHeaders.includes('x-requested-with')
}
