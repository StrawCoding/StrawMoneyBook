import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

import { createPlaywrightCliRunner } from './playwright-cli-runtime.mjs'

const execFileAsync = promisify(execFile)
const frontendDir = resolve(fileURLToPath(new URL('..', import.meta.url)))
const previewPort = Number(process.env.REIMB_SELECT_PLAYWRIGHT_PORT || 4194)
const baseUrl = `http://127.0.0.1:${previewPort}`
const { runPlaywrightCli, evalPage, ensurePlaywrightChromium } = createPlaywrightCliRunner({
  label: 'reimbursement-select',
  port: previewPort,
})

async function completeOnboarding() {
  await runPlaywrightCli(['eval', `() => {
    try {
      localStorage.setItem('strawmoneybook.ui.layout', 'modern')
    } catch {}
    return true
  }`], { raw: true })

  for (let attempt = 0; attempt < 120; attempt += 1) {
    const state = await evalPage(`() => ({
      hasBottomNav: Boolean(document.querySelector('[data-testid=bottom-nav]')),
      welcome: Boolean(document.querySelector('.welcome-root')),
    })`)
    if (state.hasBottomNav) return
    if (state.welcome) break
    await delay(400)
  }

  const welcome = await evalPage(`() => Boolean(document.querySelector('.welcome-root'))`)
  if (welcome) {
    await runPlaywrightCli(['click', "button:has-text('Next'), button:has-text('下一步'), button:has-text('次へ')"])
    await delay(900)
    await runPlaywrightCli(['fill', '.welcome-root input.input', `Playwright Reimb Select ${Date.now()}`])
    await runPlaywrightCli(['click', "button:has-text('Create Ledger'), button:has-text('建立帳本'), button:has-text('帳簿を作成')"])
    await delay(2500)
    const accountInputs = '.welcome-root input.input'
    await runPlaywrightCli(['fill', `${accountInputs} >> nth=0`, 'Cash'])
    await runPlaywrightCli(['fill', `${accountInputs} >> nth=1`, 'Wallet'])
    await runPlaywrightCli(['click', "button:has-text('Create Account'), button:has-text('建立帳戶'), button:has-text('口座を作成')"])
    await delay(3000)
  }

  const intro = await evalPage(`() => window.location.pathname.includes('/welcome/intro') || Boolean(document.querySelector('.intro-root'))`)
  if (intro) {
    await runPlaywrightCli(['click', "button:has-text('Start now'), button:has-text('先開始使用'), button:has-text('Skip'), button:has-text('今すぐ始める')"])
    await delay(1500)
  }

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const state = await evalPage(`() => ({
      hasBottomNav: Boolean(document.querySelector('[data-testid=bottom-nav]')),
    })`)
    if (state.hasBottomNav) return
    await delay(500)
  }
  throw new Error('onboarding failed: bottom-nav missing')
}

async function waitForPreviewReady() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/`)
      if (response.ok) return
    } catch {
      // retry
    }
    await delay(500)
  }
  throw new Error(`preview server not ready at ${baseUrl}`)
}
console.log('--- Playwright: reimbursement select mode + action bar ---')

if (!process.env.SMB_SKIP_WEB_BUILD) {
  console.log('Building web preview bundle...')
  await execFileAsync('npm', ['run', 'build:web'], {
    cwd: frontendDir,
    maxBuffer: 8 * 1024 * 1024,
    timeout: 600000,
  })
}

const preview = spawn(
  resolve(frontendDir, 'node_modules/.bin/vite'),
  ['preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'],
  { cwd: frontendDir, stdio: 'ignore' },
)
await waitForPreviewReady()
await ensurePlaywrightChromium()

try {
  await runPlaywrightCli(['open', `${baseUrl}/`], { raw: true })
  await completeOnboarding()
  // One page for the whole flow: switching stages must not add history entries.
  await runPlaywrightCli(['goto', `${baseUrl}/features`])
  await delay(1200)
  await runPlaywrightCli(['click', '[data-testid=feature-link-reimbursements]'])
  await delay(1200)
  const stagePath = async () => evalPage(`() => ({
    path: location.pathname + location.search,
    active: document.querySelector('.claim-flow-stage.on')?.getAttribute('data-testid') ?? '',
    reimb: Boolean(document.querySelector('[data-testid=reimbursement-list-view]')),
    claims: Boolean(document.querySelector('[data-testid=claim-sheet-list-view]')),
    title: document.querySelectorAll('.habitat-page-title').length,
  })`)
  let st = await stagePath()
  assert.equal(st.path, '/reimbursements', JSON.stringify(st))
  assert.equal(st.reimb, true, JSON.stringify(st))
  if (process.env.SMB_SHOT_DIR) await runPlaywrightCli(['screenshot', '--filename', `${process.env.SMB_SHOT_DIR}/flow-pending.png`])
  const histBefore = await evalPage(`() => history.length`)
  // Local state (the 已報銷 sub-tab) must survive a round trip: stage bodies are kept alive.
  await runPlaywrightCli(['click', '.tab-row .btn >> nth=1'])
  await delay(300)
  await runPlaywrightCli(['click', '[data-testid=claim-flow-claiming]'])
  await delay(900)
  st = await stagePath()
  assert.equal(st.path, '/claim-sheets', JSON.stringify(st))
  assert.equal(st.claims, true, JSON.stringify(st))
  assert.equal(st.reimb, false, JSON.stringify(st))
  assert.equal(st.title, 1, `single page title ${JSON.stringify(st)}`)
  if (process.env.SMB_SHOT_DIR) await runPlaywrightCli(['screenshot', '--filename', `${process.env.SMB_SHOT_DIR}/flow-claiming.png`])
  await runPlaywrightCli(['click', '[data-testid=claim-flow-settled]'])
  await delay(900)
  st = await stagePath()
  assert.equal(st.path, '/claim-sheets?tab=completed', JSON.stringify(st))
  assert.equal(st.active, 'claim-flow-settled', JSON.stringify(st))
  await runPlaywrightCli(['click', '[data-testid=claim-flow-pending]'])
  await delay(900)
  st = await stagePath()
  assert.equal(st.path, '/reimbursements', JSON.stringify(st))
  assert.equal(st.reimb, true, JSON.stringify(st))
  const histAfter = await evalPage(`() => history.length`)
  const subTab = await evalPage(`() => [...document.querySelectorAll('.tab-row .btn')].findIndex((b) => b.classList.contains('primary'))`)
  assert.equal(subTab, 1, `reimbursed sub-tab must survive a stage round trip (got ${subTab})`)
  assert.equal(histAfter, histBefore, `stage switches must not push history (${histBefore} -> ${histAfter})`)
  await runPlaywrightCli(['go-back'])
  await delay(900)
  st = await stagePath()
  assert.equal(st.path, '/features', `back from any stage must leave the flow ${JSON.stringify(st)}`)
  console.log('PASS: three stages share one page; switching adds no history; back leaves to /features')

  await runPlaywrightCli(['goto', `${baseUrl}/reimbursements`])
  await delay(1800)

  // Seed the store after the page's own load() so the list has rows without a DB fixture.
  await evalPage(`() => {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const store = pinia._s.get('reimbursement')
    const mk = (id, name, minor) => ({
      id, category_name: name, amount_minor: -minor, is_reimbursable: 1,
      reimbursed_minor: 0, occurred_at: new Date().toISOString(), note: '', type: 'expense',
    })
    store.pendingItems = [mk('t1', 'Transport', 149000), mk('t2', 'Meals', 86000)]
    return true
  }`)
  await delay(500)

  const idle = await evalPage(`() => ({
    flow: Boolean(document.querySelector('[data-testid=claim-flow-summary]')),
    stages: document.querySelectorAll('.claim-flow-stage').length,
    checkboxes: document.querySelectorAll('.entry-select input').length,
    moreButtons: document.querySelectorAll('[data-testid=reimbursement-row-more]').length,
    selectToggle: Boolean(document.querySelector('[data-testid=reimbursement-select-enter]')),
    actionBar: Boolean(document.querySelector('[data-testid=reimbursement-action-bar]')),
  })`)
  assert.equal(idle.flow, true, JSON.stringify(idle))
  assert.equal(idle.stages, 3, JSON.stringify(idle))
  assert.equal(idle.checkboxes, 2, `checkboxes must always be visible ${JSON.stringify(idle)}`)
  assert.equal(idle.moreButtons, 0, JSON.stringify(idle))
  assert.equal(idle.selectToggle, false, JSON.stringify(idle))
  assert.equal(idle.actionBar, false, JSON.stringify(idle))
  console.log('PASS: checkboxes always visible, no more-button, no select toggle, no action bar when nothing selected')

  // Long press opens the row menu.
  await evalPage(`() => {
    const el = document.querySelector('.entry-body')
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'touch' }))
    return true
  }`)
  await delay(700)
  const menu = await evalPage(`() => ({
    open: Boolean(document.querySelector('[data-testid=reimbursement-row-menu]')),
    path: location.pathname,
  })`)
  assert.equal(menu.open, true, JSON.stringify(menu))
  await evalPage(`() => {
    document.querySelector('.entry-body').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    window.dispatchEvent(new Event('app:request-close-overlay'))
    return true
  }`)
  await delay(400)
  const afterMenu = await evalPage(`() => ({ path: location.pathname, open: Boolean(document.querySelector('[data-testid=reimbursement-row-menu]')) })`)
  assert.equal(afterMenu.path, '/reimbursements', `long press must not navigate ${JSON.stringify(afterMenu)}`)
  assert.equal(afterMenu.open, false, JSON.stringify(afterMenu))
  console.log('PASS: long press opens the row menu without navigating')

  await runPlaywrightCli(['click', '.entry-select >> nth=0'])
  await delay(300)
  const selecting = await evalPage(`() => {
    const bar = document.querySelector('[data-testid=reimbursement-action-bar]')
    const nav = document.querySelector('[data-testid=bottom-nav]')
    const b = bar?.getBoundingClientRect()
    const n = nav?.getBoundingClientRect()
    const row = document.querySelector('.entry')
    return {
      checked: document.querySelectorAll('.entry-select input:checked').length,
      hasBar: Boolean(bar),
      barBottom: b?.bottom ?? null,
      navTop: n?.top ?? null,
      rowBg: getComputedStyle(row).backgroundColor,
      addClaimDisabled: document.querySelector('[data-testid=reimbursement-bar-add-claim]')?.disabled ?? null,
    }
  }`)
  assert.equal(selecting.checked, 1, JSON.stringify(selecting))
  assert.equal(selecting.hasBar, true, JSON.stringify(selecting))
  assert.equal(selecting.addClaimDisabled, false, JSON.stringify(selecting))
  assert.match(selecting.rowBg, /rgba\(0, 0, 0, 0\)|transparent/, `selected row must have no background ${JSON.stringify(selecting)}`)
  if (selecting.navTop !== null) {
    assert.ok(selecting.barBottom <= selecting.navTop + 1, `action bar overlaps bottom nav ${JSON.stringify(selecting)}`)
  }
  if (process.env.SMB_SHOT_DIR) await runPlaywrightCli(['screenshot', '--filename', `${process.env.SMB_SHOT_DIR}/reimb-select.png`])
  console.log('PASS: checking a row shows the action bar above bottom nav, row has no background')


  await runPlaywrightCli(['click', '[data-testid=reimbursement-bar-add-claim]'])
  await delay(2000)
  const claim = await evalPage(`() => ({
    path: location.pathname,
    sheet: Boolean(document.querySelector('[data-testid=claim-create-title]')),
    steps: document.querySelectorAll('[data-testid=claim-wizard-steps] li').length,
  })`)
  assert.equal(claim.path, '/claim-sheets', JSON.stringify(claim))
  assert.equal(claim.sheet, true, JSON.stringify(claim))
  assert.equal(claim.steps, 3, JSON.stringify(claim))
  console.log('PASS: add-to-claim opens the claim wizard')

  // Second time: the claim stage is already alive, so the wizard must open via activation.
  await runPlaywrightCli(['click', '[data-testid=claim-wizard-back], button:has-text("取消"), button:has-text("Cancel")']).catch(() => {})
  await evalPage(`() => { window.dispatchEvent(new Event('app:request-close-overlay')); return true }`)
  await delay(500)
  await runPlaywrightCli(['click', '[data-testid=claim-flow-pending]'])
  await delay(1200)
  await evalPage(`() => {
    const store = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('reimbursement')
    store.pendingItems = [{ id: 't9', category_name: 'Taxi', amount_minor: -50000, is_reimbursable: 1, reimbursed_minor: 0, occurred_at: new Date().toISOString(), note: '', type: 'expense' }]
    return true
  }`)
  await delay(400)
  await runPlaywrightCli(['click', '.entry-select >> nth=0'])
  await runPlaywrightCli(['click', '[data-testid=reimbursement-bar-add-claim]'])
  await delay(1500)
  const again = await evalPage(`() => ({
    path: location.pathname,
    query: location.search,
    sheet: Boolean(document.querySelector('[data-testid=claim-create-title]')),
  })`)
  assert.equal(again.path, '/claim-sheets', JSON.stringify(again))
  assert.equal(again.sheet, true, `wizard must open when the claim stage is reactivated ${JSON.stringify(again)}`)
  assert.equal(again.query.includes('create'), false, `create flag must be consumed ${JSON.stringify(again)}`)
  console.log('PASS: add-to-claim opens the wizard again after the claim stage was kept alive')
} finally {
  preview.kill('SIGTERM')
  await runPlaywrightCli(['close']).catch(() => {})
}
