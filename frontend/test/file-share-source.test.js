import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

const shareJava = read('android/app/src/main/java/com/strawcoding/strawmoneybook/FileSharePlugin.java')
const mainActivity = read('android/app/src/main/java/com/strawcoding/strawmoneybook/MainActivity.java')
const exportService = read('src/core/services/export.service.js')
const analysisView = read('src/ui/views/analysis.vue')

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

test('export service exposes shareFileUrl backed by the FileShare plugin', () => {
  assert.match(exportService, /registerPlugin\('FileShare'\)/)
  assert.match(exportService, /export async function shareFileUrl\(/)
  assert.match(exportService, /FileShare\.shareFile\(/)
})

test('analysis export result offers a native share button next to open', () => {
  assert.match(analysisView, /data-testid="analysis-direct-share-file-btn"/)
  assert.match(analysisView, /@click="shareExportLink"/)
  assert.match(analysisView, /shareFileUrl,/)
})
