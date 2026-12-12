import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.NODE_ENV = 'production'
process.env.SHARED_LEDGER_TOKEN_SECRET = 'synthetic-google-web-oauth-store-key'
process.env.SHARED_LEDGER_DB_FILE ??= join(tmpdir(), `strawmb-google-web-oauth-${process.pid}.sqlite`)
process.env.GOOGLE_AUTH_WEB_CLIENT_ID = 'test.apps.googleusercontent.com'
process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'test-client-secret'
process.env.GOOGLE_OAUTH_CLIENT_SHARED_KEY = 'test-native-client-key'

const { resolveGoogleOAuthRoute } = await import('../src/routes/google-oauth.js')
const originalFetch = globalThis.fetch

after(() => {
  globalThis.fetch = originalFetch
})

function makeResponse(request) {
  return {
    __request: request,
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
  picture: 'https://example.com/avatar.png',
})).toString('base64url')}.signature`

before(() => {
  globalThis.fetch = async (url, init = {}) => {
    assert.equal(String(url), 'https://oauth2.googleapis.com/token')
    const params = new URLSearchParams(init.body)
    if (params.get('grant_type') === 'authorization_code') {
      assert.equal(params.get('redirect_uri'), 'https://www.strawmb.com')
      return new Response(JSON.stringify({
        access_token: 'short-lived-access-token',
        refresh_token: 'long-lived-refresh-token',
        expires_in: 3600,
        scope: 'openid email profile https://www.googleapis.com/auth/drive.appdata',
        id_token: idToken,
      }), { status: 200 })
    }
    assert.equal(params.get('grant_type'), 'refresh_token')
    assert.equal(params.get('refresh_token'), 'long-lived-refresh-token')
    return new Response(JSON.stringify({
      access_token: 'refreshed-access-token',
      expires_in: 3600,
      scope: 'openid email profile https://www.googleapis.com/auth/drive.appdata',
    }), { status: 200 })
  }
})

test('web authorization-code exchange validates origin/X-Requested-With and keeps refresh token HttpOnly', async () => {
  const route = resolveGoogleOAuthRoute('POST', ['exchange'])
  assert.equal(route?.name, 'google_oauth_exchange')
  const req = makeRequest({
    path: '/api/google/oauth/exchange',
    body: { code: 'one-time-auth-code', redirectUri: 'https://www.strawmb.com' },
  })
  const res = makeResponse(req)
  await route.handler(req, res)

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

test('web refresh reads the protected cookie and never returns the refresh token', async () => {
  const exchangeRoute = resolveGoogleOAuthRoute('POST', ['exchange'])
  const exchangeReq = makeRequest({
    path: '/api/google/oauth/exchange',
    body: { code: 'one-time-auth-code', redirectUri: 'https://www.strawmb.com' },
  })
  const exchangeRes = makeResponse(exchangeReq)
  await exchangeRoute.handler(exchangeReq, exchangeRes)
  const cookie = String(exchangeRes.headers['set-cookie']).split(';')[0]
  assert.ok(cookie)

  const route = resolveGoogleOAuthRoute('POST', ['refresh'])
  const req = makeRequest({
    path: '/api/google/oauth/refresh',
    headers: { cookie },
    body: {},
  })
  const res = makeResponse(req)
  await route.handler(req, res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.payload.accessToken, 'refreshed-access-token')
  assert.equal('refreshToken' in res.payload, false)
})

test('web OAuth rejects untrusted origins and missing X-Requested-With', async () => {
  const route = resolveGoogleOAuthRoute('POST', ['exchange'])
  for (const req of [
    makeRequest({ path: '/api/google/oauth/exchange', origin: 'https://evil.example' }),
    makeRequest({ path: '/api/google/oauth/exchange', headers: { 'x-requested-with': '' } }),
  ]) {
    const res = makeResponse(req)
    await route.handler(req, res)
    assert.equal(res.statusCode, 401)
    assert.equal(res.payload.error, 'unauthorized_client')
  }
})

test('web redirect OAuth start returns a state and stores it in an HttpOnly cookie', async () => {
  const route = resolveGoogleOAuthRoute('POST', ['start'])
  assert.equal(route?.name, 'google_oauth_start')
  const req = makeRequest({ path: '/api/google/oauth/start', body: {} })
  const res = makeResponse(req)
  await route.handler(req, res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['access-control-allow-origin'], 'https://www.strawmb.com')
  assert.equal(res.headers['access-control-allow-credentials'], 'true')
  assert.match(res.headers['set-cookie'], /smb_google_web_oauth_state=/)
  assert.match(res.headers['set-cookie'], /HttpOnly/i)
  assert.match(res.headers['set-cookie'], /Max-Age=600/i)
  assert.match(res.headers['set-cookie'], /Secure/i)
  assert.match(res.headers['set-cookie'], /SameSite=Lax/i)
  assert.equal(res.payload.state.length >= 32, true)
})

test('web redirect OAuth callback validates one-time state and exchanges at the API callback URI', async () => {
  const startRoute = resolveGoogleOAuthRoute('POST', ['start'])
  const startReq = makeRequest({ path: '/api/google/oauth/start', body: {} })
  const startRes = makeResponse(startReq)
  await startRoute.handler(startReq, startRes)
  const state = String(startRes.payload?.state ?? '')
  const stateCookie = String(startRes.headers['set-cookie']).split(';')[0]
  assert.ok(state)
  assert.ok(stateCookie)

  const callbackUri = 'https://api.strawmb.com/api/google/oauth/callback'
  const previousFetch = globalThis.fetch
  let exchangeCount = 0
  globalThis.fetch = async (url, init = {}) => {
    exchangeCount += 1
    assert.equal(String(url), 'https://oauth2.googleapis.com/token')
    const params = new URLSearchParams(init.body)
    assert.equal(params.get('grant_type'), 'authorization_code')
    assert.equal(params.get('redirect_uri'), callbackUri)
    return new Response(JSON.stringify({
      access_token: 'redirect-access-token',
      refresh_token: 'redirect-refresh-token',
      expires_in: 3600,
      scope: 'openid email profile https://www.googleapis.com/auth/drive.appdata',
      id_token: idToken,
    }), { status: 200 })
  }

  try {
    const route = resolveGoogleOAuthRoute('GET', ['callback'])
    assert.equal(route?.name, 'google_oauth_callback')
    const req = makeRequest({
      method: 'GET',
      path: `${callbackUri}?code=one-time-redirect-code&state=${encodeURIComponent(state)}`,
      headers: { cookie: stateCookie },
    })
    const res = makeResponse(req)
    await route.handler(req, res)

    assert.equal(res.statusCode, 302)
    assert.equal(res.headers.location, 'https://www.strawmb.com/app/#/settings/auto-backup?google_oauth=connected')
    assert.equal(res.headers['referrer-policy'], 'no-referrer')
    assert.equal(exchangeCount, 1)
    const cookies = Array.isArray(res.headers['set-cookie']) ? res.headers['set-cookie'] : [res.headers['set-cookie']]
    assert.ok(cookies.some((cookie) => /smb_google_web_refresh=.*HttpOnly/i.test(cookie)))
    assert.ok(cookies.some((cookie) => /smb_google_web_oauth_state=; Max-Age=0/i.test(cookie)))

    const replayReq = makeRequest({
      method: 'GET',
      path: `${callbackUri}?code=one-time-redirect-code&state=${encodeURIComponent(state)}`,
      headers: { cookie: stateCookie },
    })
    const replayRes = makeResponse(replayReq)
    await route.handler(replayReq, replayRes)
    assert.equal(replayRes.statusCode, 400)
    assert.equal(replayRes.payload?.error, 'invalid_oauth_state')
    assert.equal(exchangeCount, 1, 'a replayed state must be rejected before contacting Google')
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('web redirect OAuth callback rejects a mismatched state without exchanging the code', async () => {
  const route = resolveGoogleOAuthRoute('GET', ['callback'])
  assert.equal(route?.name, 'google_oauth_callback')
  const req = makeRequest({
    method: 'GET',
    path: '/api/google/oauth/callback?code=one-time-redirect-code&state=wrong-state',
    headers: { cookie: 'smb_google_web_oauth_state=expected-state' },
  })
  const res = makeResponse(req)
  await route.handler(req, res)

  assert.equal(res.statusCode, 400)
  assert.equal(res.payload?.error, 'invalid_oauth_state')
})

test('web redirect OAuth callback rejects a missing state cookie before token exchange', async () => {
  const route = resolveGoogleOAuthRoute('GET', ['callback'])
  const previousFetch = globalThis.fetch
  let exchangeCount = 0
  globalThis.fetch = async () => {
    exchangeCount += 1
    throw new Error('callback must reject before contacting Google')
  }
  try {
    const req = makeRequest({
      method: 'GET',
      path: '/api/google/oauth/callback?code=one-time-redirect-code&state=state-without-cookie',
      headers: { cookie: '' },
    })
    const res = makeResponse(req)
    await route.handler(req, res)
    assert.equal(res.statusCode, 400)
    assert.equal(res.payload?.error, 'invalid_oauth_state')
    assert.equal(exchangeCount, 0)
    assert.match(String(res.headers['set-cookie']), /smb_google_web_oauth_state=; Max-Age=0/)
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('internal OAuth state service requires the server secret and consumes state once', async () => {
  const route = resolveGoogleOAuthRoute('POST', ['state-service'])
  assert.equal(route?.name, 'google_oauth_state_service')

  const deniedReq = makeRequest({ path: '/api/google/oauth/state-service', body: { action: 'issue' } })
  const deniedRes = makeResponse(deniedReq)
  await route.handler(deniedReq, deniedRes)
  assert.equal(deniedRes.statusCode, 401)

  const issueReq = makeRequest({
    path: '/api/google/oauth/state-service',
    headers: { authorization: 'Bearer test-client-secret' },
    body: { action: 'issue' },
  })
  const issueRes = makeResponse(issueReq)
  await route.handler(issueReq, issueRes)
  assert.equal(issueRes.statusCode, 200)
  assert.ok(issueRes.payload?.state)
  assert.ok(Date.parse(issueRes.payload?.expiresAt) > Date.now())

  const consumeReq = makeRequest({
    path: '/api/google/oauth/state-service',
    headers: { authorization: 'Bearer test-client-secret' },
    body: { action: 'consume', state: issueRes.payload.state },
  })
  const consumeRes = makeResponse(consumeReq)
  await route.handler(consumeReq, consumeRes)
  assert.equal(consumeRes.statusCode, 200)
  assert.deepEqual(consumeRes.payload, { consumed: true })

  const replayRes = makeResponse(consumeReq)
  await route.handler(consumeReq, replayRes)
  assert.equal(replayRes.statusCode, 400)
  assert.equal(replayRes.payload?.error, 'invalid_oauth_state')
})

test('web refresh clears the HttpOnly session cookie when Google returns invalid_grant', async () => {
  const exchangeRoute = resolveGoogleOAuthRoute('POST', ['exchange'])
  const exchangeReq = makeRequest({
    path: '/api/google/oauth/exchange',
    body: { code: 'one-time-auth-code', redirectUri: 'https://www.strawmb.com' },
  })
  const exchangeRes = makeResponse(exchangeReq)
  await exchangeRoute.handler(exchangeReq, exchangeRes)
  const cookie = String(exchangeRes.headers['set-cookie']).split(';')[0]
  const route = resolveGoogleOAuthRoute('POST', ['refresh'])
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 })
  try {
    const req = makeRequest({ path: '/api/google/oauth/refresh', headers: { cookie }, body: {} })
    const res = makeResponse(req)
    await route.handler(req, res)
    assert.equal(res.statusCode, 400)
    assert.equal(res.payload?.error, 'google_token_refresh_failed')
    assert.match(String(res.headers['set-cookie']), /^smb_google_web_refresh=; Max-Age=0/)
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('web revoke clears the HttpOnly session cookie even when Google revoke is unreachable', async () => {
  const exchangeRoute = resolveGoogleOAuthRoute('POST', ['exchange'])
  const exchangeReq = makeRequest({
    path: '/api/google/oauth/exchange',
    body: { code: 'one-time-auth-code', redirectUri: 'https://www.strawmb.com' },
  })
  const exchangeRes = makeResponse(exchangeReq)
  await exchangeRoute.handler(exchangeReq, exchangeRes)
  const cookie = String(exchangeRes.headers['set-cookie']).split(';')[0]
  const route = resolveGoogleOAuthRoute('POST', ['revoke'])
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => { throw new Error('Google revoke unavailable') }
  try {
    const req = makeRequest({ path: '/api/google/oauth/revoke', headers: { cookie }, body: {} })
    const res = makeResponse(req)
    await route.handler(req, res)
    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.payload, { disconnected: true, revoked: false })
    assert.match(String(res.headers['set-cookie']), /^smb_google_web_refresh=; Max-Age=0/)
  } finally {
    globalThis.fetch = previousFetch
  }
})
