import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const claimSheetSource = readFileSync(
  resolve(import.meta.dirname, '../src/ui/views/claims/ClaimSheetListPage.vue'),
  'utf8',
)

// Create flow state and submit stay in ClaimSheetListPage; the input markup lives in ClaimSheetDraftForm.
const createFlowSource = [
  '../src/ui/views/claims/ClaimSheetListPage.vue',
  '../src/ui/components/claims/ClaimSheetDraftForm.vue',
].map((rel) => readFileSync(resolve(import.meta.dirname, rel), 'utf8')).join('\n')

const claimDetailSource = readFileSync(
  resolve(import.meta.dirname, '../src/ui/views/claims/ClaimSheetDetailPage.vue'),
  'utf8',
)

const paymentSheetSource = readFileSync(
  resolve(import.meta.dirname, '../src/ui/components/claims/ClaimSheetRecordPaymentSheet.vue'),
  'utf8',
)

test('claim sheet create form includes a counterparty field and passes it to the service', () => {
  assert.match(createFlowSource, /v-model="form\.counterpartyName"/)
  assert.match(createFlowSource, /createForm = reactive\(\{[\s\S]*editingClaimId: '',[\s\S]*counterpartyName: ''/)
  assert.match(createFlowSource, /createForm\.counterpartyName = ''/)
  assert.match(createFlowSource, /const payload = \{[\s\S]*counterpartyName: createForm\.counterpartyName/)
  assert.match(createFlowSource, /await createReimbursementDraft\(ledgerStore\.activeLedgerId, payload\)/)
})

test('claim sheet surfaces the counterparty in list and detail flows', () => {
  assert.match(claimSheetSource, /v-if="claim\.counterparty_name"/)
  assert.match(claimDetailSource, /v-if="claim\.counterparty_name"/)
  assert.match(paymentSheetSource, /v-if="targetClaim\.counterparty_name"/)
})

test('claim sheet list imports isClaimCollecting for status labels', () => {
  assert.match(claimSheetSource, /isClaimCollecting\(claim\)/)
  assert.match(
    claimSheetSource,
    /from '@\/core\/utils\/claim-sheet-payment'[\s\S]*isClaimCollecting/,
  )
})
