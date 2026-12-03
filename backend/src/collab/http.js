const PROD_ALLOWED_ORIGINS = [
  'https://strawmb.com',
  'https://www.strawmb.com',
  'https://api.strawmb.com',
  'https://localhost',
  'capacitor://localhost',
  'ionic://localhost',
]

const DEV_ALLOWED_ORIGINS = [
  ...PROD_ALLOWED_ORIGINS,
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'https://127.0.0.1:5173',
  'https://localhost:5173',
  'http://127.0.0.1:4173',
  'http://localhost:4173',
  'https://127.0.0.1:4173',
  'https://localhost:4173',
  'http://127.0.0.1:8787',
  'http://localhost:8787',
]

const ENV_ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)
const ALLOW_ALL_ORIGINS = ENV_ALLOWED_ORIGINS.includes('*')

const ALLOWED_ORIGINS = new Set(
  ENV_ALLOWED_ORIGINS.length && !ALLOW_ALL_ORIGINS
    ? ENV_ALLOWED_ORIGINS
    : (process.env.NODE_ENV === 'production' ? PROD_ALLOWED_ORIGINS : DEV_ALLOWED_ORIGINS),
)

function isAllowedStawmbOrigin(origin) {
  let parsed = null
  try {
    parsed = new URL(origin)
  } catch {
    return false
  }

  if (parsed.protocol !== 'https:') return false
  const hostname = String(parsed.hostname ?? '').trim().toLowerCase()
  return hostname === 'strawmb.com' || hostname.endsWith('.strawmb.com')
}

function getRequestOrigin(req) {
  return String(req?.headers?.origin ?? '').trim()
}

function getClientIp(req) {
  // Priority order (most trustworthy first):
  //
  // 1. CF-Connecting-IP — set by Cloudflare, cannot be spoofed by clients.
  //    Cloudflare strips any client-provided CF-Connecting-IP before forwarding.
  //
  // 2. X-Real-IP — typically set by nginx (`set_real_ip_from` + `real_ip_header`).
  //    Contains a single, already-resolved client IP.
  //
  // 3. X-Forwarded-For (rightmost non-trusted entry) — standard proxy chain header.
  //    Taking the LAST entry (rightmost) gives the IP added by the nearest trusted proxy,
  //    which the client cannot forge. Contrast: taking the FIRST entry is unsafe because
  //    clients can prepend arbitrary values.
  //
  // 4. socket.remoteAddress — fallback when no proxy headers are present (direct connection).
  //
  // IMPORTANT: Ensure your reverse proxy (nginx / Cloudflare) clears or overwrites
  // X-Forwarded-For before forwarding to this server so a client cannot inject fake entries.

  const cfConnectingIp = String(req?.headers?.['cf-connecting-ip'] ?? '').trim()
  if (cfConnectingIp) return cfConnectingIp

  const xRealIp = String(req?.headers?.['x-real-ip'] ?? '').trim()
  if (xRealIp) return xRealIp

  const forwardedFor = String(req?.headers?.['x-forwarded-for'] ?? '').trim()
  if (forwardedFor) {
    const entries = forwardedFor.split(',')
    const rightmost = entries[entries.length - 1].trim()
    if (rightmost) return rightmost
  }

  const socketIp = String(req?.socket?.remoteAddress ?? '').trim()
  return socketIp || 'unknown'
}

function getUserAgent(req) {
  return String(req?.headers?.['user-agent'] ?? '').trim()
}

function isOriginAllowed(req) {
  if (ALLOW_ALL_ORIGINS) return true
  const origin = getRequestOrigin(req)
  if (!origin) return true
  if (ALLOWED_ORIGINS.has(origin)) return true
  return isAllowedStawmbOrigin(origin)
}

function setSecurityHeaders(res, { crossOriginResourcePolicy = 'same-site' } = {}) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()')
  res.setHeader('Cross-Origin-Resource-Policy', crossOriginResourcePolicy)
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload')
  }
}

function wantsCredentialedCors(req) {
  const header = String(
    req?.headers?.['x-straw-auth-storage']
    ?? req?.headers?.['X-Straw-Auth-Storage']
    ?? '',
  ).trim().toLowerCase()
  if (header === 'cookie') return true
  const webOAuthHeader = String(
    req?.headers?.['x-requested-with']
    ?? req?.headers?.['X-Requested-With']
    ?? '',
  ).trim().toLowerCase()
  if (webOAuthHeader === 'xmlhttprequest') return true

  const nativeClient = String(
    req?.headers?.['x-straw-native-client']
    ?? req?.headers?.['X-Straw-Native-Client']
    ?? '',
  ).trim()
  if (nativeClient) return true

  // credentials:include always attaches Cookie when present. A health/GET probe
  // that forgot X-Straw-Auth-Storage would otherwise get ACAO:* under
  // ALLOW_ALL_ORIGINS and become Failed to fetch → einvoice_network_failed.
  const cookie = String(req?.headers?.cookie ?? req?.headers?.Cookie ?? '').trim()
  if (cookie) return true

  // A CORS preflight (OPTIONS) request never carries the actual custom request
  // header; the browser only advertises it via Access-Control-Request-Headers.
  // We must still treat the preflight as credentialed so the response reflects a
  // specific Origin + Access-Control-Allow-Credentials. Returning a wildcard
  // ACAO here makes the browser reject the subsequent credentialed request
  // (credentials: include) → Failed to fetch → shared_ledger_network_error.
  const requestedHeaders = String(
    req?.headers?.['access-control-request-headers']
    ?? req?.headers?.['Access-Control-Request-Headers']
    ?? '',
  ).toLowerCase()
  if (!requestedHeaders) return false
  const normalizedHeaders = requestedHeaders
    .split(',')
    .map((name) => name.trim())
  return normalizedHeaders.includes('x-straw-auth-storage')
    || normalizedHeaders.includes('x-straw-native-client')
    || normalizedHeaders.includes('x-requested-with')
}

function isCrossSiteApiRequest(req) {
  const origin = getRequestOrigin(req)
  if (!origin || !isOriginAllowed(req)) return false
  try {
    const originHost = new URL(origin).host.toLowerCase()
    const apiHost = String(req?.headers?.host ?? '').trim().toLowerCase()
    if (!apiHost) return true
    return originHost !== apiHost
  } catch {
    return false
  }
}

function setCorsHeaders(res) {
  const req = res.__request
  const origin = getRequestOrigin(req)
  res.setHeader('Vary', 'Origin')
  const credentialed = wantsCredentialedCors(req)
  const originAllowed = Boolean(origin) && (ALLOW_ALL_ORIGINS || isOriginAllowed(req))
  const reflectsCrossOrigin = Boolean(
    origin
    && originAllowed
    && (credentialed || !ALLOW_ALL_ORIGINS),
  )

  // Capacitor / web clients load from https://localhost while the API lives on
  // api.strawmb.com. CORS may allow the response, but CORP: same-site still
  // blocks cross-site fetch() from reading it → Failed to fetch.
  setSecurityHeaders(res, {
    crossOriginResourcePolicy: isCrossSiteApiRequest(req) ? 'cross-origin' : 'same-site',
  })

  if (reflectsCrossOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    if (credentialed || !ALLOW_ALL_ORIGINS) {
      res.setHeader('Access-Control-Allow-Credentials', 'true')
    }
  } else if (ALLOW_ALL_ORIGINS) {
    res.setHeader('Access-Control-Allow-Origin', '*')
  } else if (origin && isOriginAllowed(req)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token, X-Straw-Client-Key, X-Straw-Auth-Storage, X-Straw-Native-Client, X-Requested-With')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res)
  res.status(statusCode).json(payload)
}

function parseBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body)
    } catch {
      return {}
    }
  }
  return {}
}

function normalizePath(req, mountBasePath = '') {
  const host = String(req.headers?.host ?? 'localhost')
  const url = new URL(String(req.url ?? '/'), `http://${host}`)
  let pathname = String(url.pathname ?? '/').trim() || '/'
  if (mountBasePath && pathname.startsWith(mountBasePath)) {
    pathname = pathname.slice(mountBasePath.length) || '/'
  }
  pathname = pathname.replace(/\/+$/, '') || '/'
  return pathname.startsWith('/') ? pathname : `/${pathname}`
}

function splitPathSegments(req, mountBasePath = '') {
  return normalizePath(req, mountBasePath).split('/').filter(Boolean)
}

function methodGuard(req, res, allowedMethods = []) {
  if (req.method === 'OPTIONS') {
    if (!isOriginAllowed(req)) {
      sendJson(res, 403, { error: 'origin_not_allowed', message: 'origin not allowed' })
      return true
    }
    setCorsHeaders(res)
    res.status(204).end()
    return true
  }

  if (!allowedMethods.includes(req.method)) {
    sendJson(res, 405, { error: 'method_not_allowed' })
    return true
  }

  return false
}

function normalizeText(value) {
  return String(value ?? '').trim()
}

function extractBearerToken(req) {
  const header = String(req.headers?.authorization ?? req.headers?.Authorization ?? '').trim()
  if (!header.toLowerCase().startsWith('bearer ')) return ''
  return header.slice(7).trim()
}

function serializeRouteError(error, {
  fallbackCode = 'request_failed',
  fallbackMessage = 'request failed',
  defaultStatus = 400,
  extendPayload = null,
} = {}) {
  const payload = {
    error: String(error?.code ?? fallbackCode),
    message: String(error?.message ?? error ?? fallbackMessage),
  }

  if (typeof extendPayload === 'function') {
    Object.assign(payload, extendPayload(error) ?? {})
  } else if (extendPayload && typeof extendPayload === 'object') {
    Object.assign(payload, extendPayload)
  }

  return {
    status: Number(error?.status ?? defaultStatus) || defaultStatus,
    payload,
  }
}

function sendRouteError(res, error, options = {}) {
  const { status, payload } = serializeRouteError(error, options)
  sendJson(res, status, payload)
  return { status, payload }
}

export {
  extractBearerToken,
  getClientIp,
  getRequestOrigin,
  getUserAgent,
  isOriginAllowed,
  methodGuard,
  normalizePath,
  normalizeText,
  parseBody,
  sendRouteError,
  sendJson,
  serializeRouteError,
  setSecurityHeaders,
  splitPathSegments,
}
