// iOS Safari 軟鍵盤不會縮小 layout viewport（dvh／fixed 底部仍被鍵盤蓋住）。
// 以 visualViewport 算出鍵盤實際佔用的高度，寫入 --keyboard-inset，
// 讓底部 sheet 遮罩等元素抬高到鍵盤上方。

export function computeKeyboardInset(win) {
  const vv = win?.visualViewport
  if (!vv) return 0
  const occluded = win.innerHeight - vv.height - vv.offsetTop
  return Math.max(0, Math.round(occluded))
}

export function installKeyboardInsetTracking(win = typeof window === 'undefined' ? undefined : window) {
  const vv = win?.visualViewport
  if (!vv) return () => {}

  const root = win.document.documentElement
  let frame = 0

  const apply = () => {
    frame = 0
    root.style.setProperty('--keyboard-inset', `${computeKeyboardInset(win)}px`)
  }
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(apply)
  }

  vv.addEventListener('resize', schedule)
  vv.addEventListener('scroll', schedule)
  apply()

  return () => {
    vv.removeEventListener('resize', schedule)
    vv.removeEventListener('scroll', schedule)
    if (frame) win.cancelAnimationFrame(frame)
    root.style.removeProperty('--keyboard-inset')
  }
}
