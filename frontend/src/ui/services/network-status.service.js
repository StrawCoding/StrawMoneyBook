import { ref } from 'vue'

// 網路狀態：供離線橫幅使用。'online' 事件由 app-runtime 另行接上重試流程。
export const isOnlineRef = ref(true)
export const pendingSharedSyncCountRef = ref(0)

export function readOnlineState(win) {
  return win?.navigator?.onLine !== false
}

export function installNetworkStatus(win = typeof window === 'undefined' ? undefined : window, { getPendingCount = () => 0 } = {}) {
  if (!win?.addEventListener) return () => {}

  const refreshPending = () => {
    pendingSharedSyncCountRef.value = Number(getPendingCount()) || 0
  }
  const onOnline = () => {
    isOnlineRef.value = true
    refreshPending()
  }
  const onOffline = () => {
    isOnlineRef.value = false
    refreshPending()
  }
  const onDataMutated = () => refreshPending()

  isOnlineRef.value = readOnlineState(win)
  refreshPending()
  win.addEventListener('online', onOnline)
  win.addEventListener('offline', onOffline)
  win.addEventListener('app:data-mutated', onDataMutated)

  return () => {
    win.removeEventListener('online', onOnline)
    win.removeEventListener('offline', onOffline)
    win.removeEventListener('app:data-mutated', onDataMutated)
  }
}
