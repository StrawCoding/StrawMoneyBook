import { registerPlugin } from '@capacitor/core'
import { isNativeIosUi } from '@/ui/services/native-ui.service'

const NativeNav = registerPlugin('NativeNav')

/** iOS 原生殼才啟用 UITabBar；其餘平台維持 Vue BottomNav。 */
export function isNativeTabBarEnabled() {
  return isNativeIosUi()
}

export async function configureNativeTabBar({ items, activeKey, tint }) {
  await NativeNav.configure({
    items: items.map(({ key, label, symbol }) => ({ key, label, symbol })),
    activeKey: activeKey ?? null,
    tint: tint ?? null,
  })
}

export async function onNativeTabBarHeight(handler) {
  const handle = await NativeNav.addListener('tabBarHeight', (event) => handler(Number(event?.height ?? 0)))
  return () => handle.remove()
}

export function setNativeTabActive(key) {
  return NativeNav.setActive({ key: key ?? null }).catch(() => {})
}

export async function setNativeTabBarVisible(visible) {
  const result = await NativeNav.setVisible({ visible: Boolean(visible) })
  return Number(result?.height ?? 0)
}

/** 回傳取消監聽函式。 */
export async function onNativeTabSelected(handler) {
  const handle = await NativeNav.addListener('tabSelected', (event) => handler(String(event?.key ?? '')))
  return () => handle.remove()
}
