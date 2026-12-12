import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const frontendRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const read = (rel) => readFileSync(resolve(frontendRoot, rel), 'utf8')

test('fully paid claim sheets are editable and reopen to approved when they owe again', () => {
  const service = read('src/core/services/reimbursement.service.js')
  const repo = read('src/core/repositories/reimbursement.repo.js')

  assert.match(
    service,
    /if \(String\(updated\?\.status \?\? ''\) === 'paid' && claimRemainingMinor\(updated\) > 0\) \{\s+await reopenReimbursementAfterPaidEdit\(ledgerId, normalizedReimbursementId\)/u,
  )
  assert.match(
    repo,
    /export async function reopenReimbursementAfterPaidEdit[\s\S]*?SET status = 'approved',\s+paid_at = NULL,\s+paid_tx_id = NULL/u,
  )
})
