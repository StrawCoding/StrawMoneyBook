import { Capacitor } from '@capacitor/core'

// 只在 web／PWA 註冊 Service Worker。原生 APK（capacitor:// 來源）不註冊，
// 避免 WebView 內的離線快取干擾已內建的資產。
export function canRegisterServiceWorker({
  platform = Capacitor.getPlatform(),
  hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  isDev = Boolean(import.meta.env?.DEV),
} = {}) {
  return platform === 'web' && hasServiceWorker && !isDev
}

// 要求持久化儲存，降低瀏覽器在配額壓力下清除 IndexedDB（本機帳本所在處）的機率。
export async function requestPersistentStorage(nav = typeof navigator === 'undefined' ? undefined : navigator) {
  try {
    if (!nav?.storage?.persist) return false
    if (typeof nav.storage.persisted === 'function' && await nav.storage.persisted()) return true
    return Boolean(await nav.storage.persist())
  } catch {
    return false
  }
}

// iOS Safari 分頁（未加入主畫面）的網站資料可能被 ITP 清除，需提醒使用者。
export function isIosSafariTab({
  userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  standalone = typeof navigator === 'undefined' ? false : navigator.standalone === true,
  displayModeStandalone = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(display-mode: standalone)').matches,
} = {}) {
  const isIos = /iPhone|iPad|iPod/.test(String(userAgent))
  return isIos && !standalone && !displayModeStandalone
}

// virtual:pwa-register 只存在於 vite build 產物，因此以動態匯入載入。
export async function registerOfflineShell({ onNeedRefresh, onOfflineReady } = {}) {
  if (!canRegisterServiceWorker()) return null
  const { registerSW } = await import('virtual:pwa-register')
  return registerSW({
    immediate: true,
    onNeedRefresh,
    onOfflineReady,
    onRegisterError(error) {
      console.warn('[pwa] service worker registration failed', error)
    },
  })
}
