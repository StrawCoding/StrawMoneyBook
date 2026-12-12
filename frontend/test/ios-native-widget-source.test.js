import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../ios/App/${p}`, import.meta.url), 'utf8')

test('iOS 專案含 WidgetKit extension、嵌入 App 且共用 App Group', () => {
  const pbx = read('App.xcodeproj/project.pbxproj')
  assert.match(pbx, /StrawMoneyWidget\.appex/)
  assert.match(pbx, /Embed Foundation Extensions/)
  assert.match(pbx, /com\.strawcoding\.strawmoneybook\.widget/)
  for (const f of ['App/App.entitlements', 'StrawMoneyWidget/StrawMoneyWidget.entitlements']) {
    assert.match(read(f), /group\.com\.strawcoding\.strawmoneybook/)
  }
})

test('iOS HomeWidget 外掛與 JS 契約一致並已註冊', () => {
  const plugin = read('App/HomeWidgetPlugin.swift')
  assert.match(plugin, /jsName = "HomeWidget"/)
  assert.match(plugin, /updateSummary/)
  assert.match(plugin, /clearSummary/)
  assert.match(plugin, /WidgetCenter\.shared\.reloadAllTimelines/)
  assert.match(read('App/MainViewController.swift'), /registerPluginInstance\(HomeWidgetPlugin\(\)\)/)
  assert.match(read('App/Base.lproj/Main.storyboard'), /customClass="MainViewController"/)
  assert.ok(existsSync(new URL('../ios/App/StrawMoneyWidget/StrawMoneyWidget.swift', import.meta.url)))
})

test('Widget 與外掛使用同一組 UserDefaults key', () => {
  const widget = read('StrawMoneyWidget/StrawMoneyWidget.swift')
  assert.match(widget, /summary_v1/)
  assert.match(read('App/HomeWidgetPlugin.swift'), /summary_v1/)
  assert.match(widget, /import WidgetKit/)
  assert.match(widget, /import Charts/)
})

test('iOS 原生互動外掛（確認框／日期選擇／觸覺／分享）已註冊並與 JS 契約一致', () => {
  const ui = read('App/NativeUIPlugin.swift')
  assert.match(ui, /jsName = "NativeUI"/)
  for (const m of ['confirm', 'pickDateTime', 'haptic']) assert.match(ui, new RegExp(`name: "${m}"`))
  assert.match(ui, /UIAlertController/)
  assert.match(ui, /UIDatePicker/)
  const share = read('App/FileSharePlugin.swift')
  assert.match(share, /jsName = "FileShare"/)
  assert.match(share, /UIActivityViewController/)
  const vc = read('App/MainViewController.swift')
  assert.match(vc, /NativeUIPlugin\(\)/)
  assert.match(vc, /FileSharePlugin\(\)/)
  const pbx = read('App.xcodeproj/project.pbxproj')
  assert.match(pbx, /NativeUIPlugin\.swift in Sources/)
  assert.match(pbx, /FileSharePlugin\.swift in Sources/)
})

test('iOS 導覽列改用原生 UITabBar 並與 Vue 共用導覽項目', () => {
  const nav = read('App/NativeNavPlugin.swift')
  assert.match(nav, /jsName = "NativeNav"/)
  for (const m of ['configure', 'setActive', 'setVisible']) assert.match(nav, new RegExp(`name: "${m}"`))
  assert.match(nav, /tabSelected/)
  const vc = read('App/MainViewController.swift')
  assert.match(vc, /UITabBar/)
  assert.match(vc, /NativeNavPlugin\(\)/)
  assert.match(read('App.xcodeproj/project.pbxproj'), /NativeNavPlugin\.swift in Sources/)
  const items = readFileSync(new URL('../src/ui/components/layout/nav-items.js', import.meta.url), 'utf8')
  for (const k of ['home', 'analysis', 'assets', 'features', 'settings']) assert.match(items, new RegExp(`key: '${k}'`))
  assert.match(items, /symbol: 'house\.fill'/)
  const bottom = readFileSync(new URL('../src/ui/components/layout/BottomNav.vue', import.meta.url), 'utf8')
  assert.match(bottom, /from '@\/ui\/components\/layout\/nav-items'/)
})

test('原生 tab bar 不得回灌 safe-area，且原生失敗時保留 Vue 導覽列', () => {
  const vc = read('App/MainViewController.swift')
  assert.doesNotMatch(vc, /additionalSafeAreaInsets/)
  assert.match(vc, /onHeightChange/)
  const app = readFileSync(new URL('../src/ui/App.vue', import.meta.url), 'utf8')
  assert.match(app, /useVueBottomNav = computed\(\(\) => !nativeTabBar \|\| !nativeTabReady\.value\)/)
  assert.match(app, /keep Vue bottom nav/)
  assert.match(app, /--native-tabbar-height/)
})
