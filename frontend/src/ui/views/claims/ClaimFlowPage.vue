<template>
  <HabitatPageShell
    :title="t('claim_flow.title')"
    :kicker="t('reimbursement.habitat_hello')"
    test-id="claim-flow-view"
    back-to="/features"
  >
    <ClaimFlowSummary :active="stage" :claims="claims" />
    <!-- Keep both stage bodies alive so selection, sub-tab and open state survive stage switches. -->
    <KeepAlive>
      <component :is="stage === 'pending' ? ReimbursementListPage : ClaimSheetListPage" />
    </KeepAlive>
  </HabitatPageShell>
</template>

<script setup>
// One page for the whole reimbursement -> claim -> settled flow. The three stages are switched with
// router.replace, so moving between them never adds history entries (no back-button ping-pong).
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import HabitatPageShell from '@/ui/components/layout/HabitatPageShell.vue'
import ClaimFlowSummary from '@/ui/components/claims/ClaimFlowSummary.vue'
import ReimbursementListPage from '@/ui/views/reimbursements/ReimbursementListPage.vue'
import ClaimSheetListPage from '@/ui/views/claims/ClaimSheetListPage.vue'
import { useI18n } from '@/ui/services/i18n.service'
import { useLedgerStore } from '@/ui/stores/ledger.store'
import { loadReimbursementDashboard } from '@/core/services/reimbursement.service'

const route = useRoute()
const ledgerStore = useLedgerStore()
const { t } = useI18n()

const claims = ref([])

const stage = computed(() => {
  if (route.name === 'reimbursements') return 'pending'
  return String(route.query.tab ?? '').trim() === 'completed' ? 'settled' : 'claiming'
})

async function reload() {
  if (!ledgerStore.activeLedgerId) return
  try {
    const dashboard = await loadReimbursementDashboard(ledgerStore.activeLedgerId)
    claims.value = dashboard?.claims ?? []
  } catch {
    claims.value = []
  }
}

provide('claimFlow', {
  reload,
  setClaims(next) {
    claims.value = Array.isArray(next) ? next : []
  },
})

onMounted(reload)
watch(() => ledgerStore.activeLedgerId, () => {
  claims.value = []
  void reload()
})
</script>

<style>
/* Embedded stage bodies add no wrapper box: their sections flow inside the page's own stack. */
.claim-flow-embedded {
  display: contents;
}
</style>
