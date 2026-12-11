import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

const shareJava = read('android/app/src/main/java/com/strawcoding/strawmoneybook/FileSharePlugin.java')
const mainActivity = read('android/app/src/main/java/com/strawcoding/strawmoneybook/MainActivity.java')
const exportService = read('src/core/services/export.service.js')

function functionBody(source, signature) {
  const start = source.indexOf(signature)
  assert.notEqual(start, -1, `missing ${signature}`)
  // Body opens after the parameter list's closing ") {", not at the first "{" (destructured params).
  const open = source.indexOf(') {', start) + 2
  let depth = 0
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1
    if (source[i] === '}') {
      depth -= 1
      if (depth === 0) return source.slice(open, i + 1)
    }
  }
  throw new Error(`unterminated ${signature}`)
}

test('native FileShare plugin shares via ACTION_SEND with ClipData and read grant', () => {
  assert.match(shareJava, /@CapacitorPlugin\(name = "FileShare"\)/)
  assert.match(shareJava, /Intent\.ACTION_SEND\b/)
  assert.match(shareJava, /putExtra\(Intent\.EXTRA_STREAM, targetUri\)/)
  assert.match(shareJava, /setClipData\(ClipData\.newRawUri/)
  assert.match(shareJava, /FLAG_GRANT_READ_URI_PERMISSION/)
  assert.doesNotMatch(shareJava, /Intent\.ACTION_VIEW/)
})

test('FileSharePlugin is registered in MainActivity', () => {
  assert.match(mainActivity, /registerPlugin\(FileSharePlugin\.class\)/)
})

test('shareExportFile calls navigator.share synchronously (no await before it, iOS gesture rule)', () => {
  const body = functionBody(exportService, 'export function shareExportFile(')
  assert.doesNotMatch(body, /\bawait\b/)
  const shareIndex = body.indexOf('navigator.share({')
  assert.notEqual(shareIndex, -1)
  assert.doesNotMatch(body.slice(0, shareIndex), /fetch\(/)
})

test('web share reads the export Blob from the registry, not via fetch', () => {
  const canShare = functionBody(exportService, 'export function canShareExportFile(')
  assert.match(canShare, /navigator\.canShare/)
  assert.doesNotMatch(exportService, /await fetch\(/)
  assert.match(exportService, /exportBlobByUrl\.get\(/)
  assert.match(exportService, /exportBlobByUrl\.set\(url, blob\)/)
})

test('every PDF/CSV export result surface offers the shared share action', () => {
  const surfaces = [
    'src/ui/views/analysis.vue',
    'src/ui/views/AnalysisPrintPage.vue',
    'src/ui/views/claims/ClaimSheetDetailPage.vue',
    'src/ui/views/reimbursements/ReimbursementListPage.vue',
    'src/ui/views/settings/SettingsDataManagementPage.vue',
  ]
  for (const rel of surfaces) {
    const source = read(rel)
    assert.match(source, /shareExportFile,?/, `${rel} must import shareExportFile`)
    assert.match(source, /canShareExportFile,?/, `${rel} must import canShareExportFile`)
    assert.match(source, /shareExportFile\(/, `${rel} must call shareExportFile`)
  }
})

test('analysis toolbar export opens a format menu instead of assuming PDF', () => {
  const view = read('src/ui/views/analysis.vue')
  assert.match(view, /data-testid="analysis-export-menu-pdf"/)
  assert.match(view, /data-testid="analysis-export-menu-csv"/)
  assert.match(view, /@click="toggleExportMenu"/)
  assert.doesNotMatch(view, /data-testid="analysis-export-direct-btn"[\s\S]{0,300}@click="exportPdfDirect"/)
})
