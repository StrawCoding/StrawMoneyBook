/** 主導覽項目（Vue BottomNav 與 iOS 原生 UITabBar 共用）。symbol = SF Symbols 名稱。 */
export const NAV_ITEMS = [
  { key: 'home', to: '/', labelKey: 'nav.home', icon: 'fa-solid fa-house', symbol: 'house.fill' },
  { key: 'analysis', to: '/analysis', labelKey: 'nav.analysis', icon: 'fa-solid fa-chart-pie', symbol: 'chart.pie.fill' },
  { key: 'assets', to: '/assets', labelKey: 'nav.assets', icon: 'fa-solid fa-wallet', symbol: 'wallet.pass.fill' },
  { key: 'features', to: '/features', labelKey: 'nav.features', icon: 'fa-solid fa-grip', symbol: 'square.grid.2x2.fill' },
  { key: 'settings', to: '/settings', labelKey: 'nav.settings', icon: 'fa-solid fa-gear', symbol: 'gearshape.fill' },
]
