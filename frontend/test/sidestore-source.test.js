import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildSideStoreSource } from '../scripts/sync-sidestore-source.mjs'

test('SideStore 來源：欄位完整且下載網址對應 Release 資產命名', () => {
  const src = buildSideStoreSource('1.7.5', {}, { size: 123, now: new Date('2026-12-12T00:00:00Z') })
  const app = src.apps[0]
  assert.equal(app.bundleIdentifier, 'com.strawcoding.strawmoneybook')
  assert.equal(app.version, '1.7.5')
  assert.equal(app.size, 123)
  assert.match(app.downloadURL, /\/releases\/download\/v1\.7\.5\/StrawMoneyBook-1\.7\.5-unsigned\.ipa$/)
  assert.equal(app.versions[0].downloadURL, app.downloadURL)
})

test('SideStore 來源：同版本重跑不改 versionDate；新版本才更新', () => {
  const first = buildSideStoreSource('1.7.5', {}, { now: new Date('2026-01-01T00:00:00Z') })
  const again = buildSideStoreSource('1.7.5', first, { now: new Date('2026-02-02T00:00:00Z') })
  assert.equal(again.apps[0].versionDate, first.apps[0].versionDate)
  const next = buildSideStoreSource('1.7.6', first, { now: new Date('2026-02-02T00:00:00Z') })
  assert.equal(next.apps[0].versionDate, '2026-02-02T00:00:00.000Z')
})

test('已提交的 sidestore.json 版本與 package.json 一致，且 workflow 會上傳 IPA 到 Release', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const json = JSON.parse(readFileSync(new URL('../public/sidestore.json', import.meta.url), 'utf8'))
  assert.equal(json.apps[0].version, pkg.version)
  const wf = readFileSync(new URL('../../.github/workflows/ios-ipa.yml', import.meta.url), 'utf8')
  assert.match(wf, /action-gh-release@v2/)
  assert.match(pkg.scripts['sync:app-update-manifest'], /sync-sidestore-source\.mjs/)
})
