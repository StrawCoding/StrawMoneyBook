import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  resolveRouteTransitionKey,
  setRouteStageMinHeight,
} from '../src/ui/composables/app-shell-runtime.helpers.js'

const source = readFileSync(
  resolve(import.meta.dirname, '../src/ui/App.vue'),
  'utf8',
)

test('app route transition locks stage height during page switches', () => {
  assert.match(source, /ref="routeStageRef"[\s\S]*class="route-stage"/)
  assert.match(source, /@before-leave="handleRouteBeforeLeave"/)
  assert.match(source, /@after-enter="handleRouteAfterEnter"/)
  assert.match(source, /\.route-stage \{/)
  assert.match(source, /\.route-stage\.transitioning \{/)

  const stageRef = { value: { style: {} } }
  setRouteStageMinHeight(stageRef, 42.2)
  assert.equal(stageRef.value.style.minHeight, '43px')
  setRouteStageMinHeight(stageRef, 0)
  assert.equal(stageRef.value.style.minHeight, '')
})

test('app route transition is simultaneous, opacity-only, and avoids whole-page transforms', () => {
  assert.doesNotMatch(source, /mode="out-in"/)
  assert.match(source, /opacity 150ms var\(--anim-standard\)/)
  assert.doesNotMatch(source, /transform 260ms/)
  assert.doesNotMatch(source, /translate3d\(0, 12px, 0\)/)
  const routeFadeBlock = source.match(/\.route-fade-enter-active,[\s\S]*?\n\}\n\.route-fade-enter-from/)?.[0] ?? ''
  assert.ok(routeFadeBlock.length > 0, 'route-fade rules present')
  assert.doesNotMatch(routeFadeBlock, /will-change/)
  assert.match(source, /\.route-fade-leave-active \{[\s\S]*position: absolute;/)
  assert.doesNotMatch(source, /filter:/)
  assert.doesNotMatch(source, /blur\(/)
})

test('route transition prefers stable meta key before falling back to full path', () => {
  assert.equal(
    resolveRouteTransitionKey({
      meta: { transitionKey: 'claim-sheets' },
      fullPath: '/claim-sheets?page=2',
    }),
    'claim-sheets',
  )
  assert.equal(
    resolveRouteTransitionKey({
      meta: {},
      fullPath: '/transactions/search?keyword=lunch',
    }),
    '/transactions/search?keyword=lunch',
  )
})
