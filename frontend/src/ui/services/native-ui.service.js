import { Capacitor, registerPlugin } from '@capacitor/core'

const NativeUI = registerPlugin('NativeUI')

/** 只有 iOS 原生殼才用 Apple 原生元件；Android 與網頁維持既有 Vue／瀏覽器行為。 */
export function isNativeIosUi() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'
}

/**
 * 確認對話框：iOS 用 UIAlertController，其他平台退回 window.confirm。
 * 一律回傳 Promise<boolean>。
 */
export async function confirmAction(message, options = {}) {
  if (isNativeIosUi()) {
    try {
      const result = await NativeUI.confirm({
        title: options.title ?? '',
        message: String(message ?? ''),
        confirmText: options.confirmText,
        cancelText: options.cancelText,
        destructive: options.destructive !== false,
      })
      return Boolean(result?.confirmed)
    } catch (error) {
      console.warn('[native-ui] confirm failed, fallback to window.confirm', error)
    }
  }
  return typeof window !== 'undefined' && typeof window.confirm === 'function'
    ? window.confirm(String(message ?? ''))
    : false
}

/**
 * 原生日期／時間選擇（UIDatePicker）。回傳 { date, hour, minute }；取消回傳 null。
 * 非 iOS 或原生呼叫失敗時回傳 undefined，呼叫端應退回 Vue 面板。
 */
export async function pickNativeDateTime({ date, hour = 0, minute = 0, showDate = true, showTime = true, title, doneText, cancelText, locale } = {}) {
  if (!isNativeIosUi()) return undefined
  try {
    const result = await NativeUI.pickDateTime({
      date, hour, minute, showDate, showTime, title, doneText, cancelText,
      locale,
    })
    if (result?.cancelled) return null
    return { date: result.date, hour: Number(result.hour), minute: Number(result.minute) }
  } catch (error) {
    console.warn('[native-ui] pickDateTime failed, fallback to Vue picker', error)
    return undefined
  }
}

/** 觸覺回饋（light|medium|heavy|selection|success|warning|error），失敗一律忽略。 */
export function hapticFeedback(style = 'light') {
  if (!isNativeIosUi()) return
  void NativeUI.haptic({ style }).catch(() => {})
}
