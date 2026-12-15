<template>
  <HabitatPageShell
    :title="poolTitle"
    :kicker="t('budget_page.habitat_hello')"
    test-id="budget-pool-view"
    hello-test-id="budget-pool-page"
    stack-class="budget-display-page budget-pool-page"
    back-to="/budget"
  >
    <template v-if="!isUnassigned" #toolbar>
      <div class="toolbar-cluster">
        <button
          type="button"
          class="btn icon-btn toolbar-icon"
          data-testid="budget-pool-edit"
          :aria-label="t('budgeting.edit')"
          :title="t('budgeting.edit')"
          @click="editPool"
        >
          <font-awesome-icon icon="fa-solid fa-gear" />
        </button>
      </div>
    </template>

    <BudgetCategoryTable
      v-if="section"
      :scope-id="poolId"
      @select-item="openItem"
      @go-settings="goSettings()"
    />
  </HabitatPageShell>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import HabitatPageShell from '@/ui/components/layout/HabitatPageShell.vue'
import BudgetCategoryTable from '@/ui/components/budget/BudgetCategoryTable.vue'
import { useBudgetStore } from '@/ui/stores/budget.store'
import { useLedgerStore } from '@/ui/stores/ledger.store'
import { useI18n } from '@/ui/services/i18n.service'

const route = useRoute()
const router = useRouter()
const budgetStore = useBudgetStore()
const ledgerStore = useLedgerStore()
const loaded = ref(false)
const { t } = useI18n()

const poolId = computed(() => String(route.params.id ?? '').trim())
const isUnassigned = computed(() => poolId.value === 'unassigned')
const section = computed(() => (
  budgetStore.groupedBudgetSections.find((item) => (
    (item.type === 'container' ? item.container.id : 'unassigned') === poolId.value
  )) ?? null
))
const poolTitle = computed(() => {
  if (isUnassigned.value) return t('budgeting.container.unassigned_title')
  return section.value?.container?.name ?? t('budgeting.container.title')
})

onMounted(async () => {
  // Direct open / reload: the budget store may not be populated yet.
  if (budgetStore.items.length === 0 && budgetStore.containers.length === 0) {
    try {
      await budgetStore.loadCurrentPeriod()
    } catch {
      // fall through: a pool that still cannot be found sends the user back to the overview
    }
  }
  loaded.value = true
  redirectIfMissing()
})

// Nothing to show for this id (deleted pool, other ledger): go back instead of an empty page.
function redirectIfMissing() {
  if (loaded.value && !section.value) void router.replace('/budget')
}

watch(section, redirectIfMissing)
watch(() => ledgerStore.activeLedgerId, () => {
  void router.replace('/budget')
})

function goSettings(query = {}) {
  void router.push({ path: '/budget/settings', query })
}

function openItem(item) {
  const id = String(item?.id ?? '').trim()
  goSettings(id ? { focus: 'item', id } : {})
}

function editPool() {
  goSettings({ focus: 'container', id: poolId.value })
}
</script>
