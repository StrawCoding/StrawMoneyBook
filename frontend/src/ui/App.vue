<template>
  <div class="app-shell" :class="{ booting: isBooting, 'welcome-mode': showGuidedFlow, 'full-screen-route': hideBottomNav, 'web-shell': !isNativePlatform }">
    <header v-if="!isBooting && !showGuidedFlow && !hideBrandBar" class="top-bar" data-testid="app-brand-bar">
      <div class="title-wrap">
        <img class="brand-logo" :src="BRAND_LOGO_URL" alt="StrawMoneyBook logo" />
        <div class="brand-text">
          <h1>StrawMoneyBook</h1>
        </div>
      </div>
    </header>

    <main class="page-container" :class="{ booting: isBooting, 'welcome-mode': showGuidedFlow, 'full-screen-route': hideBottomNav }">
      <transition name="boot-overlay" appear>
        <section v-if="isBooting" class="boot-layer card">
          <img class="boot-logo" :src="BRAND_LOGO_URL" alt="StrawMoneyBook logo" />
          <p class="boot-title">StrawMoneyBook</p>
          <p class="boot-subtitle">{{ t('app.loading') }}</p>
          <div class="boot-progress" aria-hidden="true" />
        </section>
      </transition>
      <template v-if="!isBooting">
        <WelcomePage v-if="showWelcomePage" />
        <router-view v-else v-slot="{ Component, route }">
          <div ref="routeStageRef" class="route-stage" :class="{ transitioning: routeTransitioning }">
            <transition
              v-if="isNativePlatform"
              name="route-fade"
              @before-enter="handleRouteBeforeEnter"
              @before-leave="handleRouteBeforeLeave"
              @after-enter="handleRouteAfterEnter"
              @after-leave="handleRouteAfterLeave"
            >
              <component :is="Component" :key="resolveRouteTransitionKey(route)" />
            </transition>
            <!-- Browser history navigation owns the web page transition. -->
            <component v-else :is="Component" :key="resolveRouteTransitionKey(route)" />
          </div>
        </router-view>
      </template>
    </main>

    <transition name="fade-scale" appear>
      <BottomNav v-if="useVueBottomNav && hasLedgers && !isBooting && !showGuidedFlow && !hideBottomNav" />
    </transition>
    <OfflineStatusBanner />
    <ToastHost />
    <AppDialog
      :open="updateDialogOpen"
      :title="t('app_update.title')"
      :message="updateDialogMessage"
      :cancel-text="t('app_update.later')"
      :confirm-text="t('app_update.google_play')"
      @close="closeUpdateDialog"
      @confirm="openUpdateInGooglePlay"
    />
    <transition name="overlay-fade">
      <section v-if="securityLocked" class="security-mask" @click.self="requestSecurityUnlock('settings_security.unlock_prompt')">
        <article class="card security-panel">
          <div class="security-icon">
            <font-awesome-icon icon="fa-solid fa-shield-halved" />
          </div>
          <h3>{{ t('settings_security.locked_title') }}</h3>
          <p class="muted security-message">{{ t('settings_security.locked_description') }}</p>
          <button class="btn primary" :disabled="securityUnlocking" @click="requestSecurityUnlock('settings_security.unlock_prompt')">
            {{ securityUnlocking ? t('settings_security.unlocking') : t('settings_security.unlock_now') }}
          </button>
        </article>
      </section>
    </transition>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Capacitor } from '@capacitor/core'
import BottomNav from '@/ui/components/layout/BottomNav.vue'
import { NAV_ITEMS } from '@/ui/components/layout/nav-items'
import {
  configureNativeTabBar,
  isNativeTabBarEnabled,
  onNativeTabBarHeight,
  onNativeTabSelected,
  setNativeTabActive,
  setNativeTabBarVisible,
} from '@/ui/services/native-nav.service'
import ToastHost from '@/ui/components/common/ToastHost.vue'
import OfflineStatusBanner from '@/ui/components/common/OfflineStatusBanner.vue'
import AppDialog from '@/ui/components/common/AppDialog.vue'
import { BRAND_LOGO_URL } from '@/ui/constants/brand-assets'
import WelcomePage from '@/ui/views/WelcomePage.vue'
import { useI18n } from '@/ui/services/i18n.service'
import { shouldShowWelcomePage } from '@/ui/services/setup-flow.service'
import { useLedgerStore } from '@/ui/stores/ledger.store'
import { useAccountStore } from '@/ui/stores/account.store'
import { useUiStore } from '@/ui/stores/ui.store'
import { useAppShellRuntime } from '@/ui/composables/useAppShellRuntime'
import { isAppShellBooting } from '@/ui/composables/app-shell-runtime.helpers'

const isNativePlatform = Capacitor.isNativePlatform()
const route = useRoute()
const router = useRouter()
const ledgerStore = useLedgerStore()
const accountStore = useAccountStore()
const uiStore = useUiStore()
const { t } = useI18n()
const hasLedgers = computed(() => ledgerStore.ledgers.length > 0)
const hasAccounts = computed(() => accountStore.accounts.length > 0)
const isBooting = computed(() => isAppShellBooting({
  ledgerReady: ledgerStore.ready,
  hasLedgers: hasLedgers.value,
  accountReady: accountStore.ready,
}))
const allowWithoutSetup = computed(() => Boolean(route.meta?.allowWithoutSetup))
const hideAppChrome = computed(() => Boolean(route.meta?.hideAppChrome))
const hideBrandBar = computed(() => Boolean(route.meta?.hideBrandBar ?? hideAppChrome.value))
const hideBottomNav = computed(() => Boolean(route.meta?.hideBottomNav ?? hideAppChrome.value))
const showWelcomePage = computed(() => shouldShowWelcomePage({
  ready: ledgerStore.ready,
  allowWithoutSetup: allowWithoutSetup.value,
  hasLedgers: hasLedgers.value,
  hasAccounts: hasAccounts.value,
  routeName: route.name,
}))
const showGuidedFlow = computed(() => showWelcomePage.value || route.name === 'post-setup-intro')
// iOS：導覽列改用原生 UITabBar（Apple 原生元件）。原生設定成功前（或失敗時）仍顯示 Vue BottomNav，避免導覽列消失。
const nativeTabBar = isNativeTabBarEnabled()
const nativeTabReady = ref(false)
const overlayOpen = ref(false)
const useVueBottomNav = computed(() => !nativeTabBar || !nativeTabReady.value)
const showMainNav = computed(() => hasLedgers.value && !isBooting.value && !showGuidedFlow.value && !hideBottomNav.value)
const showNativeTabBar = computed(() => nativeTabReady.value && showMainNav.value && !overlayOpen.value)
const cleanups = []

function applyNativeTabHeight(px) {
  const root = document.documentElement
  if (px > 0) root.style.setProperty('--native-tabbar-height', `${px}px`)
  else root.style.removeProperty('--native-tabbar-height')
}

function watchOverlays() {
  // 底部 sheet／對話框以 teleport 掛在 body；開啟時暫時收起原生 tab bar，避免蓋住 sheet 底部按鈕。
  const probe = () => { overlayOpen.value = Boolean(document.querySelector('.app-overlay-sheet-mask')) }
  const observer = new MutationObserver(probe)
  observer.observe(document.body, { childList: true })
  cleanups.push(() => observer.disconnect())
  probe()
}

async function setupNativeTabBar() {
  if (!nativeTabBar) return
  const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()
  try {
    await configureNativeTabBar({
      items: NAV_ITEMS.map((item) => ({ key: item.key, label: t(item.labelKey), symbol: item.symbol })),
      activeKey: route.meta?.tab,
      tint: primary.startsWith('#') ? primary : null,
    })
    cleanups.push(await onNativeTabBarHeight(applyNativeTabHeight))
    try {
      cleanups.push(await onNativeTabSelected((key) => {
        const target = NAV_ITEMS.find((item) => item.key === key)
        if (target && route.meta?.tab !== key) void router.push(target.to)
      }))
    } catch (error) {
      console.warn('[native-nav] tab listener failed', error)
    }
    document.documentElement.classList.add('native-tabbar')
    watchOverlays()
    applyNativeTabHeight(await setNativeTabBarVisible(showNativeTabBar.value))
    nativeTabReady.value = true // 之後 Vue BottomNav 才收起
  } catch (error) {
    console.warn('[native-nav] setup failed, keep Vue bottom nav', error)
    document.documentElement.classList.remove('native-tabbar')
  }
}

onMounted(() => { void setupNativeTabBar() })
onBeforeUnmount(() => {
  cleanups.splice(0).forEach((fn) => fn())
  if (nativeTabBar) {
    document.documentElement.classList.remove('native-tabbar')
    applyNativeTabHeight(0)
  }
})
if (nativeTabBar) {
  watch(() => route.meta?.tab, (key) => { if (nativeTabReady.value) void setNativeTabActive(key) })
  watch(showNativeTabBar, (visible) => {
    if (!nativeTabReady.value) return
    void setNativeTabBarVisible(visible).then(applyNativeTabHeight).catch(() => {})
  })
}
const {
  routeStageRef,
  routeTransitioning,
  updateDialogOpen,
  updateDialogMessage,
  closeUpdateDialog,
  openUpdateInGooglePlay,
  securityLocked,
  securityUnlocking,
  requestSecurityUnlock,
  handleRouteBeforeEnter,
  handleRouteBeforeLeave,
  handleRouteAfterEnter,
  handleRouteAfterLeave,
  resolveRouteTransitionKey,
} = useAppShellRuntime({ t, uiStore })
</script>

<style scoped>.app-shell {
  padding-top: calc(10px + var(--status-bar-height))
}
.app-shell.booting {
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding-top: 0;
  padding-bottom: 0;
}
.app-shell.welcome-mode {
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  padding-bottom: 0;
}
.app-shell.full-screen-route {
  /* hideBottomNav drops BottomNav only; brand bar can stay. Keep status-bar / notch inset. */
  padding-top: calc(10px + var(--status-bar-height));
  padding-bottom: 0;
}
.page-container.booting {
  width: min(560px, calc(100vw - 24px));
}
.page-container.welcome-mode {
  width: 100%;
  height: 100%;
  display: grid;
  align-items: center;
  overflow: hidden;
}
.page-container.full-screen-route {
  min-height: 100vh;
  min-height: 100dvh;
}
.route-stage {
  position: relative;
  width: 100%;
  min-height: 0;
}
.route-stage.transitioning {
  overflow: clip;
}
/* 同時進出（不使用 out-in）：舊頁淡出時絕對定位疊在新頁下方，避免逐頁等待與整頁 transform 動畫造成 iOS 掉幀。 */
.route-fade-enter-active,
.route-fade-leave-active {
  transition: opacity 150ms var(--anim-standard);
}
.route-fade-enter-from,
.route-fade-leave-to {
  opacity: 0;
}
.route-fade-leave-active {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  pointer-events: none;
}
.title-wrap {
  display: flex;
  align-items: center;
  gap: 10px
}
.brand-logo {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  box-shadow: 0 2px 8px color-mix(in srgb, var(--primary) 30%, transparent)
}
.brand-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.menu-btn {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  color: var(--text-soft);
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--btn-bg);
  font-size: 15px;
  transition: all var(--anim-fast) var(--anim-standard);
}
.menu-btn:active {
  transform: scale(0.93);
  background: var(--surface-highlight);
  color: var(--primary);
}
.boot-layer {
  min-height: clamp(260px, 54vh, 440px);
  display: grid;
  place-items: center;
  place-content: center;
  gap: 10px;
  border: 1px solid var(--field-border);
  background:
    radial-gradient(circle at 20% 20%, color-mix(in srgb, var(--primary) 18%, transparent), transparent 48%),
    radial-gradient(circle at 80% 0%, color-mix(in srgb, var(--ok) 22%, transparent), transparent 44%),
    var(--card);
  will-change: transform, opacity;
}
.boot-logo {
  width: 72px;
  height: 72px;
  border-radius: 16px;
  box-shadow: var(--shadow-card);
  animation: boot-logo-float 1900ms var(--anim-standard) infinite;
  will-change: transform;
}
.boot-title {
  margin: 2px 0 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.02em
}
.boot-subtitle {
  margin: 0;
  color: var(--muted);
  font-size: 14px
}
.boot-progress {
  width: min(240px, 70vw);
  height: 4px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--muted) 24%, transparent);
  overflow: hidden;
  position: relative
}
.boot-progress::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent 0%, var(--primary) 42%, transparent 85%);
  transform: translateX(-100%);
  animation: boot-progress 1250ms linear infinite;
  will-change: transform;
}
.boot-overlay-enter-active,
.boot-overlay-leave-active {
  transition: opacity var(--anim-mid) ease, transform var(--anim-mid) var(--anim-spring);
  will-change: opacity, transform;
  backface-visibility: hidden;
}
.boot-overlay-enter-from,
.boot-overlay-leave-to {
  opacity: 0;
  transform: translate3d(0, 6px, 0) scale(0.995);
}
@keyframes boot-logo-float {
  0%,
  100% {
    transform: translate3d(0, 0, 0);
  }
  50% {
    transform: translate3d(0, -4px, 0);
  }
}
@keyframes boot-progress {
  to {
    transform: translateX(100%);
  }
}
.security-mask {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding:
    max(20px, var(--status-bar-height))
    max(20px, var(--safe-area-right))
    max(20px, var(--safe-area-bottom))
    max(20px, var(--safe-area-left));
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--bg) 82%, black), color-mix(in srgb, var(--bg-soft) 88%, black)),
    var(--overlay-backdrop);
}
.security-panel {
  width: min(420px, 100%);
  padding: 20px;
  display: grid;
  gap: 12px;
  text-align: center;
}
.security-panel h3 {
  margin: 0;
}
.security-icon {
  width: 52px;
  height: 52px;
  margin: 0 auto;
  border-radius: 16px;
  display: grid;
  place-items: center;
  font-size: 22px;
  color: var(--primary);
  background: color-mix(in srgb, var(--primary) 16%, transparent);
}
.security-message {
  margin: 0;
  white-space: pre-line;
}
</style>
