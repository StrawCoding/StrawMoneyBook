/**
 * 產生 SideStore／AltStore 來源檔 public/sidestore.json。
 * 來源網址（SideStore → Sources → +）：
 *   https://raw.githubusercontent.com/StrawCoding/StrawMoneyBook/main/frontend/public/sidestore.json
 * IPA 由 .github/workflows/ios-ipa.yml 在 v* tag 時上傳到同名 GitHub Release（未簽章，由 SideStore 在裝置端簽）。
 * 版本同 package.json；versionDate 只在版本變動時更新，避免 build 時產生無謂 diff。
 *
 * Usage: node scripts/sync-sidestore-source.mjs [--size <bytes>]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const REPO = 'StrawCoding/StrawMoneyBook'
const BUNDLE_ID = 'com.strawcoding.strawmoneybook'
const FALLBACK_SIZE = 5_800_000

export function buildSideStoreSource(version, existing = {}, { size, now = new Date() } = {}) {
  const v = String(version ?? '').trim()
  if (!v) throw new Error('version is required')
  const prev = Array.isArray(existing?.apps) ? existing.apps.find((a) => a?.bundleIdentifier === BUNDLE_ID) : null
  const sameVersion = prev?.version === v
  const resolvedSize = Number.isFinite(size) && size > 0 ? Math.round(size) : (prev?.size || FALLBACK_SIZE)
  const date = sameVersion && prev?.versionDate ? prev.versionDate : now.toISOString()
  const downloadURL = `https://github.com/${REPO}/releases/download/v${v}/StrawMoneyBook-${v}-unsigned.ipa`
  const description = '個人記帳 App。收支、預算、資產、分析與共同帳本。'

  return {
    name: 'StrawMoneyBook',
    identifier: 'com.strawcoding.strawmoneybook.source',
    subtitle: 'StrawCoding 的 SideStore 來源',
    description: 'StrawMoneyBook iOS 版（未簽章 IPA，需由 SideStore 在裝置上簽署安裝）。',
    iconURL: `https://raw.githubusercontent.com/${REPO}/main/frontend/src/ui/assets/logo-icon.png`,
    website: 'https://www.strawmb.com',
    apps: [
      {
        name: 'StrawMoneyBook',
        bundleIdentifier: BUNDLE_ID,
        developerName: 'StrawCoding',
        subtitle: '記帳',
        localizedDescription: description,
        iconURL: `https://raw.githubusercontent.com/${REPO}/main/frontend/src/ui/assets/logo-icon.png`,
        tintColor: '#3A3A3C',
        category: 'finance',
        version: v,
        versionDate: date,
        versionDescription: `StrawMoneyBook ${v}`,
        downloadURL,
        size: resolvedSize,
        minOSVersion: '15.0',
        screenshotURLs: [],
        // 新版 SideStore／AltStore 讀 versions；舊版讀上方平面欄位，兩者並存。
        versions: [
          { version: v, date, localizedDescription: `StrawMoneyBook ${v}`, downloadURL, size: resolvedSize, minOSVersion: '15.0' },
        ],
      },
    ],
    news: [],
  }
}

function main() {
  const root = process.cwd()
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
  const target = resolve(root, 'public/sidestore.json')
  let existing = {}
  try { existing = JSON.parse(readFileSync(target, 'utf8')) } catch { existing = {} }
  const sizeArg = process.argv.indexOf('--size')
  const size = sizeArg > -1 ? Number(process.argv[sizeArg + 1]) : undefined
  const next = `${JSON.stringify(buildSideStoreSource(pkg.version, existing, { size }), null, 2)}\n`
  let current = ''
  try { current = readFileSync(target, 'utf8') } catch { /* new file */ }
  if (current !== next) writeFileSync(target, next, 'utf8')
}

import { fileURLToPath } from 'node:url'
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
