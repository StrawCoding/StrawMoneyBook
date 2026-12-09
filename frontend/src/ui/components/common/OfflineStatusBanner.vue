<template>
  <div v-if="!isOnlineRef" class="offline-banner" role="status" aria-live="polite">
    <span class="offline-banner-text">{{ offlineText }}</span>
    <span v-if="pendingSharedSyncCountRef > 0" class="offline-banner-pending">
      {{ pendingText }}
    </span>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { isOnlineRef, pendingSharedSyncCountRef } from '@/ui/services/network-status.service'
import { useI18n } from '@/ui/services/i18n.service'

const { t } = useI18n()

const offlineText = computed(() => t('common.offline_banner', '目前離線，資料已保存在本機'))
const pendingText = computed(() => t(
  'common.offline_pending_sync',
  { count: pendingSharedSyncCountRef.value },
))
</script>

<style scoped>
.offline-banner {
  position: fixed;
  left: max(var(--safe-area-left), 12px);
  right: max(var(--safe-area-right), 12px);
  top: calc(6px + var(--status-bar-height));
  z-index: 50;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 10px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text-soft);
  font-size: 12px;
  line-height: 1.4;
  pointer-events: none;
}

.offline-banner-pending {
  color: var(--primary);
  font-weight: 600;
}
</style>
