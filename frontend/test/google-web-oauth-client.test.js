import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const frontendDir = fileURLToPath(new URL('..', import.meta.url))
const googleBackupSource = readFileSync(
  resolve(frontendDir, 'src/ui/services/google-backup.service.js'),
  'utf8',
)

test('web GIS redirect OAuth uses API-issued state, refreshes via HttpOnly session, then revokes', async () => {
  const oldClientId = process.env.VITE_GOOGLE_WEB_CLIENT_ID
  const oldWindow = globalThis.window
  const oldGoogle = globalThis.google
  const oldFetch = globalThis.fetch
  const calls = []
  let codeClientConfig = null
  let requestedCode = false

  process.env.VITE_GOOGLE_WEB_CLIENT_ID = 'test.apps.googleusercontent.com'
  globalThis.window = {
    location: {
      protocol: 'https:',
      origin: 'https://www.strawmb.com',
      href: 'https://www.strawmb.com/app/#/settings/auto-backup',
      pathname: '/app/',
      search: '',
      hash: '#/settings/auto-backup',
    },
    history: {
      state: null,
      lastReplacedUrl: '',
      replaceState(state, _title, url) { this.state = state; this.lastReplacedUrl = url },
    },
  }
  globalThis.google = {
    accounts: {
      oauth2: {
        initCodeClient(config) {
          codeClientConfig = config
          return {
            requestCode(...args) {
              requestedCode = true
              assert.deepEqual(args, [])
            },
          }
        },
      },
    },
  }
  globalThis.fetch = async (url, init = {}) => {
    const request = {
      url: String(url),
      method: init.method,
      credentials: init.credentials,
      headers: init.headers,
      body: init.body ? JSON.parse(init.body) : null,
    }
    calls.push(request)
    if (request.url.endsWith('/start')) {
      return new Response(JSON.stringify({
        state: 'single-use-oauth-state',
        redirectUri: 'https://api.strawmb.com/api/google/oauth/callback',
      }), { status: 200 })
    }
    if (request.url.endsWith('/refresh')) {
      return new Response(JSON.stringify({
        accessToken: 'refreshed-access-token',
        expiresIn: 3600,
      }), { status: 200 })
    }
    if (request.url.endsWith('/revoke')) {
      return new Response(JSON.stringify({ disconnected: true, revoked: true }), { status: 200 })
    }
    if (request.url === 'https://openidconnect.googleapis.com/v1/userinfo') {
      return new Response(JSON.stringify({ email: 'web-user@example.com', name: 'Web User' }), { status: 200 })
    }
    throw new Error(`Unexpected fetch URL: ${request.url}`)
  }

  const vite = await createServer({
    configFile: false,
    root: frontendDir,
    mode: 'production',
    resolve: { alias: { '@': resolve(frontendDir, 'src') } },
    optimizeDeps: { noDiscovery: true, include: [], entries: [] },
    server: { middlewareMode: true },
    appType: 'custom',
  })

  try {
    const oauth = await vite.ssrLoadModule('/src/ui/services/google-web-oauth.service.js')
    await oauth.prepareGoogleWebOAuth()
    void oauth.connectGoogleWebBackup('web-user@example.com')

    assert.equal(requestedCode, true)
    assert.equal(codeClientConfig.client_id, 'test.apps.googleusercontent.com')
    assert.equal(codeClientConfig.login_hint, 'web-user@example.com')
    assert.equal(codeClientConfig.select_account, false)
    assert.equal(codeClientConfig.scope.includes('https://www.googleapis.com/auth/drive.appdata'), true)
    assert.equal(codeClientConfig.ux_mode, 'redirect')
    assert.equal(codeClientConfig.redirect_uri, 'https://api.strawmb.com/api/google/oauth/callback')
    assert.equal(codeClientConfig.state, 'single-use-oauth-state')

    const start = calls.find((call) => call.url.endsWith('/start'))
    assert.equal(start.credentials, 'include')
    assert.equal(start.headers['X-Requested-With'], 'XmlHttpRequest')
    assert.deepEqual(start.body, {})
    assert.equal(calls.some((call) => call.url.endsWith('/exchange')), false)

    const refreshed = await oauth.getGoogleWebDriveAccessToken()
    assert.equal(refreshed, 'refreshed-access-token')
    const refresh = calls.find((call) => call.url.endsWith('/refresh'))
    assert.equal(refresh.credentials, 'include')
    assert.deepEqual(refresh.body, {})

    globalThis.window.location.hash = '#/settings/auto-backup?google_oauth=connected'
    assert.equal(oauth.consumeGoogleWebOAuthRedirectResult(), 'connected')
    assert.equal(globalThis.window.history.lastReplacedUrl, '/app/#/settings/auto-backup')
    assert.deepEqual(await oauth.getGoogleWebOAuthProfile(), {
      email: 'web-user@example.com',
      name: 'Web User',
      imageUrl: '',
    })

    await oauth.disconnectGoogleWebBackup()
    assert.ok(calls.some((call) => call.url.endsWith('/revoke') && call.credentials === 'include'))
    assert.deepEqual(oauth.getCachedGoogleWebProfile(), { email: '', name: '', imageUrl: '' })
  } finally {
    await vite.close()
    globalThis.fetch = oldFetch
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
    if (oldGoogle === undefined) delete globalThis.google
    else globalThis.google = oldGoogle
    if (oldClientId === undefined) delete process.env.VITE_GOOGLE_WEB_CLIENT_ID
    else process.env.VITE_GOOGLE_WEB_CLIENT_ID = oldClientId
  }
})

test('manual Web backup forwards interactive reauthorization to Google OAuth redirect', () => {
  const match = googleBackupSource.match(/function getGoogleBackupAccessToken\([\s\S]*?\n\}/)
  assert.ok(match, 'Google backup token adapter should exist')
  assert.match(
    match[0],
    /getGoogleWebDriveAccessToken\(\{\s*interactive,\s*preferredEmail\s*\}\)/,
    'interactive manual backup must preserve the reauthorization request in Web OAuth',
  )
})
