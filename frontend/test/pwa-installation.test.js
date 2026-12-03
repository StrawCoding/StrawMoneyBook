import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const frontendRoot = resolve(import.meta.dirname, '..')
const indexHtml = readFileSync(resolve(frontendRoot, 'index.html'), 'utf8')
const manifest = JSON.parse(readFileSync(resolve(frontendRoot, 'public/manifest.webmanifest'), 'utf8'))

test('web app links a base-path-safe manifest and iOS home-screen icon', () => {
  assert.match(indexHtml, /rel="manifest" href="%BASE_URL%manifest\.webmanifest"/)
  assert.match(indexHtml, /rel="apple-touch-icon" href="%BASE_URL%apple-touch-icon\.png"/)
  assert.match(indexHtml, /apple-mobile-web-app-capable" content="yes"/)
  assert.match(indexHtml, /apple-mobile-web-app-title" content="StrawMB"/)
  assert.ok(existsSync(resolve(frontendRoot, 'public/apple-touch-icon.png')))
})

test('manifest opens the installed app in standalone mode within its hosted base path', () => {
  assert.equal(manifest.name, 'StrawMoneyBook')
  assert.equal(manifest.short_name, 'StrawMB')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, './')
  assert.equal(manifest.scope, './')
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192' && icon.type === 'image/png'))
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.type === 'image/png'))
  assert.ok(existsSync(resolve(frontendRoot, 'public/assets/icons/icon-192.png')))
  assert.ok(existsSync(resolve(frontendRoot, 'public/assets/icons/icon-512.png')))
})
