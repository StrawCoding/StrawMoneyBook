<template>
  <nav class="bottom-nav modern" data-testid="bottom-nav">
    <RouterLink
      v-for="item in items"
      :key="item.key"
      :to="item.to"
      class="nav-item"
      :class="{ active: item.key === activeTab }"
      :aria-label="item.label"
      :aria-current="item.key === activeTab ? 'location' : null"
      :title="item.label"
      :data-testid="`bottom-nav-${item.key}`"
    >
      <span class="nav-pill" aria-hidden="true">
        <font-awesome-icon :icon="item.icon" class="nav-icon" />
      </span>
      <span class="nav-label">{{ item.label }}</span>
    </RouterLink>
  </nav>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { useI18n } from '@/ui/services/i18n.service'

const route = useRoute()
const { t } = useI18n()

const NAV_ITEMS = [
  { key: 'home', to: '/', labelKey: 'nav.home', icon: 'fa-solid fa-house' },
  { key: 'analysis', to: '/analysis', labelKey: 'nav.analysis', icon: 'fa-solid fa-chart-pie' },
  { key: 'assets', to: '/assets', labelKey: 'nav.assets', icon: 'fa-solid fa-wallet' },
  { key: 'features', to: '/features', labelKey: 'nav.features', icon: 'fa-solid fa-grip' },
  { key: 'settings', to: '/settings', labelKey: 'nav.settings', icon: 'fa-solid fa-gear' },
]

const items = computed(() => NAV_ITEMS.map((item) => ({
  ...item,
  label: t(item.labelKey),
})))

const activeTab = computed(() => route.meta.tab)
</script>

<style scoped>
.bottom-nav {
  position: fixed;
  bottom: 0;
  left: max(var(--safe-area-left), calc((100vw - var(--app-max-width)) / 2));
  right: max(var(--safe-area-right), calc((100vw - var(--app-max-width)) / 2));
  width: auto;
  height: calc(72px + var(--navigation-bar-height));
  display: flex;
  align-items: flex-start;
  justify-content: space-around;
  padding-top: 8px;
  padding-bottom: var(--navigation-bar-height);
  padding-left: 8px;
  padding-right: 8px;
  background: color-mix(in srgb, var(--bg) 92%, transparent 8%);
  border-top: 1px solid var(--border);
  z-index: 40;
  will-change: transform, opacity;
}

.nav-item {
  flex: 1 1 0;
  min-width: 0;
  min-height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  text-align: center;
  text-decoration: none;
  padding: 2px 2px 0;
  border: none;
  background: transparent;
  -webkit-tap-highlight-color: transparent;
  transition: transform var(--anim-fast) var(--anim-standard);
}

.nav-item:active {
  transform: scale(0.97);
}

.nav-pill {
  width: 48px;
  max-width: 100%;
  height: 28px;
  border-radius: var(--radius-pill);
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background-color var(--anim-mid) var(--anim-standard),
    transform var(--anim-mid) var(--anim-bounce);
}

.nav-icon {
  font-size: 18px;
  color: var(--muted);
  transition:
    color var(--anim-fast) var(--anim-standard),
    transform var(--anim-mid) var(--anim-bounce);
}

.nav-label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--muted);
  transition: color var(--anim-fast) var(--anim-standard);
  line-height: 1.15;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.nav-item.active .nav-pill {
  background: color-mix(in srgb, var(--primary) 22%, transparent);
  box-shadow: 0 0 14px color-mix(in srgb, var(--primary) 30%, transparent);
  animation: nav-tab-pop var(--anim-mid) var(--anim-spring);
}

@keyframes nav-tab-pop {
  0% {
    transform: scale(0.86);
  }
  70% {
    transform: scale(1.05);
  }
  100% {
    transform: scale(1);
  }
}

.nav-item.active .nav-icon {
  color: var(--primary);
  transform: scale(1.12) translateY(-1px);
}

.nav-item.active .nav-label {
  color: var(--primary-soft);
}
</style>
