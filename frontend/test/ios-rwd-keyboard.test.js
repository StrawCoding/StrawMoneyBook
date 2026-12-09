import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { computeKeyboardInset } from '../src/ui/services/keyboard-inset.service.js'

const frontendRoot = resolve(import.meta.dirname, '..')
const indexHtml = readFileSync(resolve(frontendRoot, 'index.html'), 'utf8')
const globalCss = readFileSync(resolve(frontendRoot, 'src/ui/assets/css/global.css'), 'utf8')
const appVue = readFileSync(resolve(frontendRoot, 'src/ui/App.vue'), 'utf8')
const dialogVue = readFileSync(resolve(frontendRoot, 'src/ui/components/common/AppDialog.vue'), 'utf8')

test('computeKeyboardInset returns the height occluded by the iOS soft keyboard', () => {
  const win = { innerHeight: 844, visualViewport: { height: 480, offsetTop: 0 } }
  assert.equal(computeKeyboardInset(win), 364)
})

test('computeKeyboardInset accounts for visualViewport offsetTop and never goes negative', () => {
  assert.equal(computeKeyboardInset({ innerHeight: 844, visualViewport: { height: 480, offsetTop: 20 } }), 344)
  assert.equal(computeKeyboardInset({ innerHeight: 844, visualViewport: { height: 900, offsetTop: 0 } }), 0)
  assert.equal(computeKeyboardInset({ innerHeight: 844 }), 0)
})

test('viewport meta no longer disables pinch zoom while keeping cover for the notch', () => {
  assert.match(indexHtml, /name="viewport"\s+content="width=device-width, initial-scale=1\.0, viewport-fit=cover"/)
  assert.doesNotMatch(indexHtml, /user-scalable=no/)
  assert.doesNotMatch(indexHtml, /maximum-scale=1/)
})

test('every dvh sheet height has a vh fallback declared before it', () => {
  const lines = globalCss.split('\n')
  lines.forEach((line, index) => {
    if (!/\b(?:min-|max-)?height:[^;]*100dvh/.test(line) && !/\b(?:min-|max-)?height:[^;]*\d+dvh/.test(line)) return
    const previous = lines[index - 1] ?? ''
    assert.match(previous, /vh/, `dvh declaration without vh fallback at global.css:${index + 1}`)
  })
})

test('form controls are raised to 16px on touch pointers to stop iOS focus zoom', () => {
  assert.match(globalCss, /@media \(pointer: coarse\)\s*\{[\s\S]*?font-size: max\(16px, 1em\)/)
})

test('keyboard inset variable is defined and consumed by the overlay sheet mask', () => {
  assert.match(globalCss, /--keyboard-inset: 0px;/)
  assert.match(globalCss, /\.app-overlay-sheet-mask \{[\s\S]*?var\(--keyboard-inset\)/)
})

test('security mask and dialog keep their content clear of notch and home indicator', () => {
  assert.match(appVue, /\.security-mask \{[\s\S]*?max\(20px, var\(--safe-area-bottom\)\)/)
  assert.match(dialogVue, /\.dialog-mask-popup \{[\s\S]*?max\(18px, var\(--safe-area-bottom\)\)/)
})

test('full-width layout no longer uses 100vw for html/body max-width', () => {
  assert.match(globalCss, /html,\s*body,\s*#app \{[\s\S]*?max-width: 100%;/)
})

const appRuntimeSource = readFileSync(resolve(frontendRoot, 'src/ui/services/app-runtime.service.js'), 'utf8')
const mainSource = readFileSync(resolve(frontendRoot, 'src/main.js'), 'utf8')

test('service worker registers only for web builds that support it, never for native or dev', async () => {
  const { canRegisterServiceWorker } = await import('../src/ui/services/pwa-offline.service.js')
  assert.equal(canRegisterServiceWorker({ platform: 'web', hasServiceWorker: true, isDev: false }), true)
  assert.equal(canRegisterServiceWorker({ platform: 'android', hasServiceWorker: true, isDev: false }), false)
  assert.equal(canRegisterServiceWorker({ platform: 'ios', hasServiceWorker: true, isDev: false }), false)
  assert.equal(canRegisterServiceWorker({ platform: 'web', hasServiceWorker: false, isDev: false }), false)
  assert.equal(canRegisterServiceWorker({ platform: 'web', hasServiceWorker: true, isDev: true }), false)
})

test('iOS Safari tab is detected separately from installed home-screen app', async () => {
  const { isIosSafariTab } = await import('../src/ui/services/pwa-offline.service.js')
  const iosUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'
  assert.equal(isIosSafariTab({ userAgent: iosUa, standalone: false, displayModeStandalone: false }), true)
  assert.equal(isIosSafariTab({ userAgent: iosUa, standalone: true, displayModeStandalone: false }), false)
  assert.equal(isIosSafariTab({ userAgent: iosUa, standalone: false, displayModeStandalone: true }), false)
  assert.equal(isIosSafariTab({ userAgent: 'Mozilla/5.0 (Linux; Android 14)', standalone: false, displayModeStandalone: false }), false)
})

test('network status reflects online/offline events and pending shared-ledger count', async () => {
  const { installNetworkStatus, isOnlineRef, pendingSharedSyncCountRef } = await import('../src/ui/services/network-status.service.js')
  const listeners = {}
  const win = {
    navigator: { onLine: false },
    addEventListener: (type, fn) => { listeners[type] = fn },
    removeEventListener: (type) => { delete listeners[type] },
  }
  let pending = 2
  const stop = installNetworkStatus(win, { getPendingCount: () => pending })
  assert.equal(isOnlineRef.value, false)
  assert.equal(pendingSharedSyncCountRef.value, 2)
  pending = 0
  listeners.online()
  assert.equal(isOnlineRef.value, true)
  assert.equal(pendingSharedSyncCountRef.value, 0)
  listeners.offline()
  assert.equal(isOnlineRef.value, false)
  stop()
  assert.equal(listeners.online, undefined)
})

test('auto-backup due check also runs on foreground focus, visibility return, and network restore', () => {
  assert.match(appRuntimeSource, /addWindowListener\('online'[\s\S]*?runAutoBackupDueCheck\(runtimeState, pinia, windowObject, 'network_online'\)/)
  assert.match(appRuntimeSource, /addWindowListener\('visibilitychange'[\s\S]*?runAutoBackupDueCheck\(runtimeState, pinia, windowObject, 'visibility_visible'\)/)
  assert.match(appRuntimeSource, /addWindowListener\('focus'[\s\S]*?runAutoBackupDueCheck\(runtimeState, pinia, windowObject, 'window_focus'\)/)
})

test('offline shell registration and storage persistence are wired at boot', () => {
  assert.match(mainSource, /registerOfflineShell\(/)
  assert.match(mainSource, /requestPersistentStorage\(\)/)
  assert.match(mainSource, /installKeyboardInsetTracking\(\)/)
})
