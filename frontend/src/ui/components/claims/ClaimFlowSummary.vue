<template>
  <section class="habitat-flow-section claim-flow" data-testid="claim-flow-summary">
    <div class="claim-flow-head">
      <div
        class="claim-flow-ring"
        role="img"
        :aria-label="`${t('claim_flow.recovered')} ${percent}%`"
        :style="{ '--ring': `${percent}%` }"
      >
        <span>{{ percent }}%</span>
      </div>
      <div class="claim-flow-head-text">
        <span class="muted">{{ t('claim_flow.to_recover') }}</span>
        <MoneyText :value-minor="reimbursementStore.pendingTotalMinor" />
        <small class="muted">
          {{ t('claim_flow.recovered') }}
          <MoneyText :value-minor="reimbursementStore.reimbursedTotalMinor" />
        </small>
      </div>
    </div>

    <nav class="claim-flow-pipe" aria-label="claim-flow">
      <RouterLink
        v-for="stage in stages"
        :key="stage.key"
        :to="stage.to"
        replace
        class="claim-flow-stage"
        :class="{ on: stage.key === active }"
        :aria-current="stage.key === active ? 'page' : undefined"
        :data-testid="`claim-flow-${stage.key}`"
      >
        <strong>{{ stage.count }}</strong>
        <span>{{ stage.label }}</span>
      </RouterLink>
    </nav>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import MoneyText from '@/ui/components/common/MoneyText.vue'
import { useI18n } from '@/ui/services/i18n.service'
import { useReimbursementStore } from '@/ui/stores/reimbursement.store'
import { isClaimFullyPaid } from '@/core/utils/claim-sheet-payment'

const props = defineProps({
  /** 'pending' | 'claiming' | 'settled' */
  active: { type: String, default: 'pending' },
  claims: { type: Array, default: () => [] },
})

const { t } = useI18n()
const reimbursementStore = useReimbursementStore()

const liveClaims = computed(() => props.claims.filter((item) => item.status !== 'rejected'))
const activeClaims = computed(() => liveClaims.value.filter((item) => !isClaimFullyPaid(item)))
const completedClaims = computed(() => liveClaims.value.filter((item) => isClaimFullyPaid(item)))

const percent = computed(() => {
  const recovered = Math.max(0, reimbursementStore.reimbursedTotalMinor)
  // Reimbursements already placed on a claim still count as pending until paid, so claims are not added again.
  const total = recovered + Math.max(0, reimbursementStore.pendingTotalMinor)
  if (total <= 0) return 0
  return Math.min(100, Math.round((recovered / total) * 100))
})

const stages = computed(() => [
  {
    key: 'pending',
    label: t('claim_flow.pending'),
    count: reimbursementStore.pendingItems.length,
    to: { name: 'reimbursements' },
  },
  {
    key: 'claiming',
    label: t('claim_flow.claiming'),
    count: activeClaims.value.length,
    to: { name: 'claim-sheets' },
  },
  {
    key: 'settled',
    label: t('claim_flow.settled'),
    count: completedClaims.value.length,
    to: { name: 'claim-sheets', query: { tab: 'completed' } },
  },
])
</script>

<style scoped>
.claim-flow {
  display: grid;
  gap: 12px;
}

.claim-flow-head {
  display: flex;
  align-items: center;
  gap: 14px;
}

.claim-flow-ring {
  --ring: 0%;
  flex: 0 0 auto;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: conic-gradient(var(--primary) var(--ring), color-mix(in srgb, var(--border) 80%, transparent) 0);
}

.claim-flow-ring span {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--card);
  font-size: 13px;
  font-weight: 700;
}

.claim-flow-head-text {
  display: grid;
  gap: 2px;
  min-width: 0;
  font-size: 20px;
  font-weight: 700;
}

.claim-flow-head-text small {
  font-size: 12px;
  font-weight: 500;
}

.claim-flow-pipe {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.claim-flow-stage {
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-soft);
  color: var(--muted);
  text-decoration: none;
  font-size: 12px;
  font-weight: 650;
}

.claim-flow-stage strong {
  font-size: 18px;
  color: var(--text);
}

.claim-flow-stage.on {
  border-color: color-mix(in srgb, var(--primary) 55%, var(--border) 45%);
  background: color-mix(in srgb, var(--primary) 12%, var(--card) 88%);
  color: var(--text);
}
</style>
