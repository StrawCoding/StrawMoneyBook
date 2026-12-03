import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'

process.env.NODE_ENV = 'production'
process.env.VERCEL_ENV = 'production'
process.env.GOOGLE_AUTH_WEB_CLIENT_ID = 'test.apps.googleusercontent.com'
process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'test-client-secret'
process.env.GOOGLE_OAUTH_CLIENT_SHARED_KEY = 'test-native-client-key'

const { default: exchangeHandler } = await import('../api/google/oauth/exchange.js')
const { default: refreshHandler } = await import('../api/google/oauth/refresh.js')
const { default: revokeHandler } = await import('../api/google/oauth/revoke.js')
const { default: startHandler } = await import('../api/google/oauth/start.js')
const { default: callbackHandler } = await import('../api/google/oauth/callback.js')
const originalFetch = globalThis.fetch
const stateServiceUrl = 'https://api.strawmb.com/api/google/oauth/state-service'
const issuedStateNonces = new Set()
let stateIssueCount = 0
let googleTokenFetchCount = 0

after(() => {
  globalThis.fetch = originalFetch
})

function makeResponse() {
  return {
    statusCode: 200,
    headers: {},
    payload: null,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value },
    getHeader(name) { return this.headers[String(name).toLowerCase()] },
    status(code) { this.statusCode = code; return this },
    json(payload) { this.payload = payload; return this },
    end() { return this },
  }
}

function makeRequest({ method = 'POST', path, origin = 'https://www.strawmb.com', headers = {}, body = {} } = {}) {
  return {
    method,
    url: path,
    body,
    headers: {
      origin,
      'x-requested-with': 'XmlHttpRequest',
      'content-type': 'application/json',
      ...headers,
    },
  }
}

const idToken = `header.${Buffer.from(JSON.stringify({
  email: 'web-user@example.com',
  name: 'Web User',
})).toString('base64url')}.signature`

before(() => {
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url)
    if (target === stateServiceUrl) {
      assert.equal(init.headers?.Authorization ?? init.headers?.authorization, 'Bearer test-client-secret')
      const body = JSON.parse(String(init.body ?? '{}'))
      if (body.action === 'issue') {
        stateIssueCount += 1
        const state = randomBytes(24).toString('base64url')
        issuedStateNonces.add(state)
        return new Response(JSON.stringify({ state, expiresAt: new Date(Date.now() + 300_000).toISOString() }), { status: 200 })
      }
      if (body.action === 'consume' && issuedStateNonces.has(body.state)) {
        issuedStateNonces.delete(body.state)
        return new Response(JSON.stringify({ consumed: true }), { status: 200 })
      }
      return new Response(JSON.stringify({ error: 'invalid_oauth_state' }), { status: 400 })
    }
    if (target === 'https://oauth2.googleapis.com/revoke') {
      assert.match(String(init.body), /token=/)
      return new Response('', { status: 200 })
    }
    assert.equal(target, 'https://oauth2.googleapis.com/token')
    googleTokenFetchCount += 1
    const params = new URLSearchParams(init.body)
    if (params.get('grant_type') === 'authorization_code') {
      assert.equal(params.get('redirect_uri'), params.get('code') === 'redirect-auth-code'
        ? 'https://api.strawmb.com/api/google/oauth/callback'
        : 'https://www.strawmb.com')
      return new Response(JSON.stringify({
        access_token: 'short-lived-access-token',
        refresh_token: 'long-lived-refresh-token',
        expires_in: 3600,
        id_token: idToken,
      }), { status: 200 })
    }
    assert.equal(params.get('grant_type'), 'refresh_token')
    assert.equal(params.get('refresh_token'), 'long-lived-refresh-token')
    return new Response(JSON.stringify({
      access_token: 'refreshed-access-token',
      expires_in: 3600,
    }), { status: 200 })
  }
})

test('serverless web exchange sets encrypted HttpOnly cookie and returns no long-lived token', async () => {
  const req = makeRequest({
    path: '/api/google/oauth/exchange',
    body: { code: 'one-time-auth-code', redirectUri: 'https://www.strawmb.com' },
  })
  const res = makeResponse()
  await exchangeHandler(req, res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['access-control-allow-origin'], 'https://www.strawmb.com')
  assert.equal(res.headers['access-control-allow-credentials'], 'true')
  assert.match(res.headers['set-cookie'], /HttpOnly/i)
  assert.match(res.headers['set-cookie'], /Secure/i)
  assert.match(res.headers['set-cookie'], /SameSite=Lax/i)
  assert.doesNotMatch(res.headers['set-cookie'], /long-lived-refresh-token/)
  assert.equal(res.payload.accessToken, 'short-lived-access-token')
  assert.equal(res.payload.profile.email, 'web-user@example.com')
  assert.equal('refreshToken' in res.payload, false)
  assert.equal('idToken' in res.payload, false)
})

test('serverless refresh uses encrypted cookie and exposes only a short-lived access token', async () => {
  const exchangeReq = makeRequest({
    path: '/api/google/oauth/exchange',
    body: { code: 'one-time-auth-code', redirectUri: 'https://www.strawmb.com' },
  })
  const exchangeRes = makeResponse()
  await exchangeHandler(exchangeReq, exchangeRes)
  const cookie = String(exchangeRes.headers['set-cookie']).split(';')[0]

  const req = makeRequest({ path: '/api/google/oauth/refresh', headers: { cookie } })
  const res = makeResponse()
  await refreshHandler(req, res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.payload.accessToken, 'refreshed-access-token')
  assert.equal('refreshToken' in res.payload, false)
  assert.equal('idToken' in res.payload, false)
})

test('serverless revoke clears cookie and rejects foreign origins', async () => {
  const req = makeRequest({ path: '/api/google/oauth/revoke', origin: 'https://www.strawmb.com' })
  const res = makeResponse()
  await revokeHandler(req, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.payload.disconnected, true)
  assert.match(res.headers['set-cookie'], /Max-Age=0/)

  const deniedReq = makeRequest({ path: '/api/google/oauth/exchange', origin: 'https://attacker.example' })
  const deniedRes = makeResponse()
  await exchangeHandler(deniedReq, deniedRes)
  assert.equal(deniedRes.statusCode, 401)
})

test('serverless refresh clears the cookie when Google returns invalid_grant', async () => {
  const exchangeReq = makeRequest({ path: '/api/google/oauth/exchange', body: { code: 'one-time-auth-code', redirectUri: 'https://www.strawmb.com' } })
  const exchangeRes = makeResponse()
  await exchangeHandler(exchangeReq, exchangeRes)
  const cookie = String(exchangeRes.headers['set-cookie']).split(';')[0]
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 })
  try {
    const req = makeRequest({ path: '/api/google/oauth/refresh', headers: { cookie } })
    const res = makeResponse()
    await refreshHandler(req, res)
    assert.equal(res.statusCode, 400)
    assert.match(String(res.headers['set-cookie']), /^smb_google_web_refresh=; Max-Age=0/)
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('serverless revoke clears the cookie when Google is unreachable', async () => {
  const exchangeReq = makeRequest({ path: '/api/google/oauth/exchange', body: { code: 'one-time-auth-code', redirectUri: 'https://www.strawmb.com' } })
  const exchangeRes = makeResponse()
  await exchangeHandler(exchangeReq, exchangeRes)
  const cookie = String(exchangeRes.headers['set-cookie']).split(';')[0]
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => { throw new Error('Google revoke unavailable') }
  try {
    const req = makeRequest({ path: '/api/google/oauth/revoke', headers: { cookie } })
    const res = makeResponse()
    await revokeHandler(req, res)
    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.payload, { disconnected: true, revoked: false })
    assert.match(String(res.headers['set-cookie']), /^smb_google_web_refresh=; Max-Age=0/)
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('serverless redirect start issues a short-lived HttpOnly state cookie for the API callback', async () => {
  const req = makeRequest({ path: '/api/google/oauth/start' })
  const res = makeResponse()
  await startHandler(req, res)

  assert.equal(res.statusCode, 200)
  assert.match(res.payload.state, /^[A-Za-z0-9_-]{32,}$/)
  assert.equal(res.payload.redirectUri, 'https://api.strawmb.com/api/google/oauth/callback')
  assert.match(res.headers['set-cookie'], /smb_google_web_oauth_state=/)
  assert.match(res.headers['set-cookie'], /HttpOnly/i)
  assert.match(res.headers['set-cookie'], /Max-Age=300/i)
  assert.match(res.headers['set-cookie'], /SameSite=Lax/i)
  assert.ok(stateIssueCount > 0, 'serverless state must be issued by the durable backend service')
})

test('serverless redirect callback validates state, exchanges code, saves refresh cookie and redirects to settings', async () => {
  const startRes = makeResponse()
  await startHandler(makeRequest({ path: '/api/google/oauth/start' }), startRes)
  const state = startRes.payload.state
  const stateCookie = String(startRes.headers['set-cookie']).split(';')[0]
  const beforeExchangeCount = googleTokenFetchCount
  const req = makeRequest({
    method: 'GET',
    path: `/api/google/oauth/callback?code=redirect-auth-code&state=${encodeURIComponent(state)}`,
    headers: { origin: undefined, 'x-requested-with': undefined, cookie: stateCookie },
  })
  const res = makeResponse()
  await callbackHandler(req, res)

  assert.equal(res.statusCode, 302)
  assert.equal(res.headers.location, 'https://www.strawmb.com/app/#/settings/auto-backup?google_oauth=connected')
  const cookies = [].concat(res.headers['set-cookie'] ?? [])
  assert.ok(cookies.some((cookie) => /smb_google_web_oauth_state=; Max-Age=0/.test(cookie)))
  assert.ok(cookies.some((cookie) => /smb_google_web_refresh=/.test(cookie)))
  assert.ok(cookies.some((cookie) => /HttpOnly/i.test(cookie)))
  assert.ok(cookies.some((cookie) => /Secure/i.test(cookie)))
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.headers['referrer-policy'], 'no-referrer')
  assert.equal(googleTokenFetchCount, beforeExchangeCount + 1)

  const replayRes = makeResponse()
  await callbackHandler(req, replayRes)
  assert.equal(replayRes.statusCode, 400)
  assert.equal(replayRes.payload.error, 'invalid_oauth_state')
  assert.equal(googleTokenFetchCount, beforeExchangeCount + 1, 'replayed state must be rejected before contacting Google')
})

test('serverless redirect callback rejects mismatched state without exchanging the code', async () => {
  const req = makeRequest({
    method: 'GET',
    path: '/api/google/oauth/callback?code=redirect-auth-code&state=wrong-state',
    headers: { origin: undefined, 'x-requested-with': undefined, cookie: 'smb_google_web_oauth_state=valid-state' },
  })
  const res = makeResponse()
  await callbackHandler(req, res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.payload.error, 'invalid_oauth_state')
  assert.match(res.headers['set-cookie'], /smb_google_web_oauth_state=; Max-Age=0/)
})
