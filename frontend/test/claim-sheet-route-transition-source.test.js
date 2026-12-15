import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveRouteTransitionKey } from '../src/ui/composables/app-shell-runtime.helpers.js'

const appSource = readFileSync(
  resolve(import.meta.dirname, '../src/ui/App.vue'),
  'utf8',
)

const routerSource = readFileSync(
  resolve(import.meta.dirname, '../src/ui/router/index.js'),
  'utf8',
)

test('app supports stable route transition keys for same-page state switches', () => {
  assert.match(appSource, /<component :is="Component" :key="resolveRouteTransitionKey\(route\)" \/>/)
  assert.equal(
    resolveRouteTransitionKey({
      meta: { transitionKey: 'loans' },
      fullPath: '/loans?status=closed',
    }),
    'loans',
  )
  assert.equal(
    resolveRouteTransitionKey({
      meta: { transitionKey: '' },
      fullPath: '/claim-sheets?status=draft',
    }),
    '/claim-sheets?status=draft',
  )
})

test('reimbursements and claim sheets share one page component and one stable transition key', () => {
  // Same component + same key: switching stages (router.replace) never remounts or adds history.
  assert.match(
    routerSource,
    /name: 'reimbursements'[\s\S]*?ClaimFlowPage\.vue[\s\S]*?transitionKey: 'claim-flow'/,
  )
  assert.match(
    routerSource,
    /name: 'claim-sheets'[\s\S]*?ClaimFlowPage\.vue[\s\S]*?transitionKey: 'claim-flow'/,
  )
})

test('loan routes use stable transition keys for in-page query state switches', () => {
  assert.match(
    routerSource,
    /name: 'loans'[\s\S]*meta: \{ tab: 'home', transitionKey: 'loans' \}/,
  )
  assert.match(
    routerSource,
    /name: 'loan-counterparty-detail'[\s\S]*meta: \{ tab: 'home', transitionKey: 'loan-counterparty-detail' \}/,
  )
})
