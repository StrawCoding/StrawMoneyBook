import test from 'node:test'
import assert from 'node:assert/strict'
import { queueDeferredScrollRestore, flushDeferredScrollRestore, resetRouteScrollStateForTests } from '../src/ui/services/route-scroll.service.js'

test('new navigation invalidates scroll callbacks from the previous route', () => {
  const originalWindow = globalThis.window
  const originalDocument = globalThis.document
  const frames = []
  const calls = []
  try {
    globalThis.window = {
      innerWidth: 320, innerHeight: 640, scrollX: 0, scrollY: 0,
      scrollTo(left, top) { calls.push([left, top]); this.scrollX = left; this.scrollY = top },
      requestAnimationFrame(fn) { frames.push(fn) },
    }
    globalThis.document = { documentElement: { scrollWidth: 320, scrollHeight: 2000 } }
    resetRouteScrollStateForTests()
    queueDeferredScrollRestore({ left: 0, top: 500 })
    flushDeferredScrollRestore()
    assert.deepEqual(calls, [[0, 500]])
    queueDeferredScrollRestore({ left: 0, top: 0 })
    frames.shift()()
    assert.deepEqual(calls, [[0, 500]])
    flushDeferredScrollRestore()
    frames.shift()()
    assert.deepEqual(calls.slice(-2), [[0, 0], [0, 0]])
  } finally {
    resetRouteScrollStateForTests()
    globalThis.window = originalWindow
    globalThis.document = originalDocument
  }
})
