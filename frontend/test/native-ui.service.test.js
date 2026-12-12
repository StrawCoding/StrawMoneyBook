import test from 'node:test'
import assert from 'node:assert/strict'

test('非 iOS 原生環境：confirmAction 退回 window.confirm，pickNativeDateTime 回 undefined', async () => {
  const calls = []
  globalThis.window = { confirm: (m) => { calls.push(m); return true } }
  const { confirmAction, pickNativeDateTime, isNativeIosUi } = await import('../src/ui/services/native-ui.service.js')
  assert.equal(isNativeIosUi(), false)
  assert.equal(await confirmAction('確定？'), true)
  assert.deepEqual(calls, ['確定？'])
  assert.equal(await pickNativeDateTime({ date: '2026-12-12' }), undefined)
  delete globalThis.window
})
