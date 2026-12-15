<template>
  <HabitatPageShell
    :title="t('budgeting.title')"
    :kicker="t('budget_page.habitat_hello')"
    test-id="budget-view"
    hello-test-id="budget-display-page"
    stack-class="budget-display-page"
  >
    <template #toolbar>
      <div class="toolbar-cluster">
        <RouterLink
          class="btn icon-btn toolbar-icon"
          to="/budget/settings"
          data-testid="budget-display-settings"
          :aria-label="t('budgeting.display.settings')"
          :title="t('budgeting.display.settings')"
        >
          <font-awesome-icon icon="fa-solid fa-gear" />
        </RouterLink>
      </div>
    </template>

    <article class="card panel">
      <header class="row">
        <div>
          <h3>{{ budgetPeriodTitle }}</h3>
          <p v-if="isPayCycleMode" class="muted period-copy">
            {{ t('budgeting.period.pay_cycle_range', { start: budgetStore.period?.startDate, end: budgetStore.period?.endDate }) }}
            <span v-if="budgetStore.period?.nextPayDate">
              · {{ t('budgeting.period.next_pay_day', { date: budgetStore.period.nextPayDate }) }}
            </span>
          </p>
        </div>
        <HomeRangePicker
          v-if="!isPayCycleMode"
          mode="month"
          :month="budgetStore.monthKey"
          @update:month="pickMonth"
        />
      </header>
      <div v-if="isPayCycleMode" class="period-nav habitat-segmented-nav period-nav-row" data-testid="budget-display-period-nav">
        <button type="button" class="btn" data-testid="budget-display-period-previous" @click="goBudgetPreviousPeriod">
          {{ t('budgeting.period.previous') }}
        </button>
        <button type="button" class="btn" data-testid="budget-display-period-current" @click="goBudgetCurrentPeriod">
          {{ t('budgeting.period.current') }}
        </button>
        <button type="button" class="btn" data-testid="budget-display-period-next" @click="goBudgetNextPeriod">
          {{ t('budgeting.period.next') }}
        </button>
      </div>

      <PeriodContentTransition
        :content-key="budgetPeriodContentKey"
        :direction="periodShiftDirection"
        class="budget-period-body"
      >
      <div class="stack stat" :class="{ 'month-over': budgetStore.isMonthOver }" data-testid="budget-display-summary">
        <div class="budget-hero">
          <div
            class="budget-ring"
            :class="{ over: budgetStore.isMonthOver }"
            role="progressbar"
            :aria-valuenow="Math.min(100, Math.round(monthUsedRatio * 100))"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="budgetPeriodTitle"
            :style="{ '--ring': `${Math.min(100, Math.round(monthUsedRatio * 100))}%` }"
          >
            <span>{{ monthUsedPercentLabel }}</span>
          </div>
          <div class="budget-hero-text" :class="{ 'remain-over': budgetStore.isMonthOver }">
            <span class="muted">{{ t('budgeting.remaining') }}</span>
            <MoneyText :value-minor="budgetStore.remainMinor" />
            <small class="muted">
              {{ t('budgeting.budget_total') }} <MoneyText :value-minor="budgetStore.totalBudgetMinor" />
              · {{ t('budgeting.used') }} <MoneyText :value-minor="budgetStore.totalSpentMinor" />
            </small>
          </div>
        </div>
        <p v-if="todayStats" class="today-copy today-allowance">
          <span class="muted">{{ t('budgeting.display.today_allowance') }}</span>
          <MoneyText :value-minor="todayStats.diffMinor" />
        </p>
        <p v-if="budgetStore.reservedMinor > 0" class="muted reserved-note">
          {{ t('budgeting.display.reserved_note') }} <MoneyText :value-minor="budgetStore.reservedMinor" />
        </p>
      </div>

      <div class="row view-toggle" role="group" :aria-label="t('budgeting.display.view_toggle')">
        <button
          type="button"
          class="btn"
          :class="{ primary: viewMode === 'category' }"
          data-testid="budget-display-view-category"
          @click="viewMode = 'category'"
        >
          {{ t('budgeting.display.seg_category') }}
        </button>
        <button
          type="button"
          class="btn"
          :class="{ primary: viewMode === 'calendar' }"
          data-testid="budget-display-view-calendar"
          @click="viewMode = 'calendar'"
        >
          {{ t('budgeting.display.calendar') }}
        </button>
        <button
          type="button"
          class="btn"
          :class="{ primary: viewMode === 'list' }"
          data-testid="budget-display-view-list"
          @click="viewMode = 'list'"
        >
          {{ t('budgeting.display.list') }}
        </button>
      </div>

      <BudgetMonthCalendar
        v-if="viewMode === 'calendar'"
        :month-key="calendarMonthKey"
        :daily-stats-rows="budgetStore.dailyStatsRows"
        :period-start-date="periodStartDate"
        :period-end-date="periodEndDate"
        :today-key="todayKey"
        :selected-date-key="selectedDateKey"
        @prev-month="shiftCalendarMonth(-1)"
        @next-month="shiftCalendarMonth(1)"
        @select-day="openDayDetail"
      />
      <BudgetDailyStatsTable v-else-if="viewMode === 'list'" />
      </PeriodContentTransition>
    </article>

    <article v-if="selectedDayStats && viewMode !== 'category'" class="card panel" data-testid="budget-day-detail">
      <header class="row">
        <h3>{{ t('budgeting.display.day_detail', { date: selectedDateKey }) }}</h3>
        <button type="button" class="btn" @click="closeDayDetail">{{ t('budgeting.sheet.close') }}</button>
      </header>
      <PeriodContentTransition
        :content-key="budgetDayContentKey"
        :direction="dayShiftDirection"
        class="budget-day-body"
      >
      <div class="stat-grid">
        <div class="stat-cell">
          <span class="muted">{{ t('budgeting.daily_stats.col_planned') }}</span>
          <MoneyText :value-minor="selectedDayStats.plannedMinor" />
        </div>
        <div class="stat-cell">
          <span class="muted">{{ t('budgeting.daily_stats.col_spent') }}</span>
          <MoneyText :value-minor="selectedDayStats.spentMinor" />
        </div>
        <div class="stat-cell" :class="{ 'remain-over': selectedDayStats.diffMinor < 0 }">
          <span class="muted">{{ t('budgeting.daily_stats.col_diff') }}</span>
          <MoneyText :value-minor="selectedDayStats.diffMinor" />
        </div>
      </div>

      <ul class="breakdown-list">
        <li v-for="row in selectedDayCategoryRows" :key="row.categoryId" class="breakdown-item">
          <span class="row-icon-wrap">
            <font-awesome-icon :icon="categoryIcon(row.categoryId)" />
          </span>
          <span>{{ categoryName(row.categoryId) }}</span>
          <MoneyText :value-minor="row.spentMinor" />
        </li>
        <li v-if="selectedDayCategoryRows.length === 0" class="muted">{{ t('budgeting.display.day_empty') }}</li>
      </ul>

      <ul class="tx-list">
        <li
          v-for="tx in selectedDayTransactions"
          :key="tx.id"
          class="tx-item"
          role="button"
          tabindex="0"
          :data-testid="`budget-day-tx-${tx.id}`"
          @click="openTx(tx.id)"
          @keydown.enter.prevent="openTx(tx.id)"
        >
          <span class="row-icon-wrap">
            <font-awesome-icon :icon="txIcon(tx)" />
          </span>
          <div class="tx-main tx-main--with-badge">
            <strong>{{ txLabel(tx) }}</strong>
            <ReimbursableTransactionBadge :tx="tx" />
          </div>
          <MoneyText :value-minor="tx.amount_minor" :currency="tx.account_currency_code" tone="expense" />
        </li>
      </ul>
      </PeriodContentTransition>
    </article>

    <BudgetCategoryTable
      v-if="viewMode === 'category'"
      @select-item="openItemDetail"
      @select-pool="openPool"
      @go-settings="goSettings()"
    />

    <InputBottomSheet
      :open="isItemDetailOpen"
      :title="detailItem ? categoryName(detailItem.category_id) : t('budgeting.items_by_category')"
      :body-class="'stack detail-sheet-body'"
      :show-footer="true"
      :close-text="t('budgeting.sheet.close')"
      @close="closeItemDetail"
    >
      <template v-if="detailItem">
        <div class="detail-block">
          <small class="muted">{{ t('budgeting.sheet.category') }}</small>
          <strong>{{ categoryName(detailItem.category_id) }}</strong>
        </div>
        <div class="detail-row-grid">
          <div class="detail-block">
            <small class="muted">{{ t('budgeting.budget_total') }}</small>
            <strong>{{ formatMajor(itemBudgetMinor(detailItem)) }}</strong>
          </div>
          <div class="detail-block">
            <small class="muted">{{ t('budgeting.used') }}</small>
            <strong>{{ formatMajor(itemSpentMinorForItem(detailItem)) }}</strong>
          </div>
          <div class="detail-block">
            <small class="muted">{{ t('budgeting.remaining') }}</small>
            <strong>{{ formatMajor(itemRemainMinor(detailItem)) }}</strong>
          </div>
        </div>
      </template>
      <template #footer>
        <button class="btn primary" data-testid="budget-display-item-edit" @click="editDetailItem">
          {{ t('budgeting.edit') }}
        </button>
      </template>
    </InputBottomSheet>
  </HabitatPageShell>
</template>

<script setup>
import HabitatPageShell from '@/ui/components/layout/HabitatPageShell.vue'
import PeriodContentTransition from '@/ui/components/layout/PeriodContentTransition.vue'
import { usePeriodShiftDirection } from '@/ui/composables/usePeriodShiftDirection.js'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import MoneyText from '@/ui/components/common/MoneyText.vue'
import HomeRangePicker from '@/ui/components/common/HomeRangePicker.vue'
import InputBottomSheet from '@/ui/components/common/InputBottomSheet.vue'
import BudgetMonthCalendar from '@/ui/components/budget/BudgetMonthCalendar.vue'
import BudgetDailyStatsTable from '@/ui/components/budget/BudgetDailyStatsTable.vue'
import BudgetCategoryTable from '@/ui/components/budget/BudgetCategoryTable.vue'
import { useBudgetStore } from '@/ui/stores/budget.store'
import { useCategoryStore } from '@/ui/stores/category.store'
import { useLedgerStore } from '@/ui/stores/ledger.store'
import { useI18n, resolveIntlLocale } from '@/ui/services/i18n.service'
import { APP_BUDGET_PERIOD_SYNC_EVENT } from '@/ui/composables/useHomePeriodFilter'
import {
  dateKeyForLedgerTimeZone,
  itemDisplayBudgetMinor,
  itemDisplayRemainMinor,
  itemDisplaySpentMinor,
  shiftBudgetMonthKey,
} from '@/core/services/budget.service'
import { listTransactionsForCalendarMonth } from '@/core/services/transaction-query.service'
import { defaultCategoryExpenseIcon, normalizeFaIcon } from '@/ui/utils/fa-icon-options'
import ReimbursableTransactionBadge from '@/ui/components/transactions/ReimbursableTransactionBadge.vue'

const router = useRouter()
const budgetStore = useBudgetStore()
const categoryStore = useCategoryStore()
const ledgerStore = useLedgerStore()
const { t, locale } = useI18n()

const {
  periodShiftDirection,
  markPeriodShift,
  markPeriodShiftNeutral,
} = usePeriodShiftDirection()
const {
  periodShiftDirection: dayShiftDirection,
  markPeriodShift: markDayShift,
  markPeriodShiftNeutral: markDayShiftNeutral,
} = usePeriodShiftDirection()

const viewMode = ref('category')
const calendarMonthKey = ref('')
const selectedDateKey = ref('')
const monthTransactions = ref([])
const detailItem = ref(null)
const isItemDetailOpen = ref(false)

const isPayCycleMode = computed(() => String(ledgerStore.activeLedger?.budget_period_mode ?? '') === 'pay_cycle')
const budgetPeriodTitle = computed(() => (
  isPayCycleMode.value ? t('budgeting.period.pay_cycle_budget') : t('budgeting.monthly_budget')
))
const periodStartDate = computed(() => String(budgetStore.period?.startDate ?? `${budgetStore.monthKey}-01`))
const periodEndDate = computed(() => String(budgetStore.period?.endDate ?? `${budgetStore.monthKey}-28`))
const todayKey = computed(() => dateKeyForLedgerTimeZone(ledgerStore.activeLedger?.timezone))
const todayStats = computed(() => (
  budgetStore.dailyStatsRows.find((row) => row.dayKey === todayKey.value) ?? null
))
const monthUsedRatio = computed(() => {
  const budgetMinor = Number(budgetStore.totalBudgetMinor ?? 0)
  if (!Number.isFinite(budgetMinor) || budgetMinor <= 0) return 0
  const ratio = Number(budgetStore.totalSpentMinor ?? 0) / budgetMinor
  return Number.isFinite(ratio) ? ratio : 0
})
const monthUsedPercentLabel = computed(() => `${Math.round(monthUsedRatio.value * 100)}%`)
const selectedDayStats = computed(() => (
  budgetStore.dailyStatsRows.find((row) => row.dayKey === selectedDateKey.value) ?? null
))
const selectedDayCategoryRows = computed(() => (
  selectedDateKey.value ? budgetStore.spentByCategoryOnDay(selectedDateKey.value) : []
))
const budgetCategoryIds = computed(() => new Set(
  budgetStore.items.map((item) => String(item?.category_id ?? '').trim()).filter(Boolean),
))
const selectedDayTransactions = computed(() => {
  const dayKey = selectedDateKey.value
  if (!dayKey) return []
  return monthTransactions.value.filter((tx) => {
    if (String(tx?.type ?? '') !== 'expense') return false
    if (Number(tx?.include_in_budget ?? 1) !== 1) return false
    if (!budgetCategoryIds.value.has(String(tx?.category_id ?? '').trim())) return false
    return dateKeyFromIso(tx?.occurred_at) === dayKey
  })
})

watch(
  () => [budgetStore.period?.startDate, budgetStore.period?.endDate, budgetStore.monthKey],
  () => {
    syncCalendarMonthToPeriod()
  },
)

watch(
  () => [ledgerStore.activeLedgerId, calendarMonthKey.value],
  () => {
    void loadMonthTransactions()
  },
)

function syncCalendarMonthToPeriod() {
  const startMonth = String(periodStartDate.value ?? '').slice(0, 7)
  const endMonth = String(periodEndDate.value ?? '').slice(0, 7)
  const todayMonth = String(todayKey.value ?? '').slice(0, 7)
  const current = calendarMonthKey.value
  if (current && current >= startMonth && current <= endMonth) return
  calendarMonthKey.value = (
    todayMonth && todayMonth >= startMonth && todayMonth <= endMonth
      ? todayMonth
      : (startMonth || budgetStore.monthKey)
  )
}

const budgetPeriodContentKey = computed(() => {
  const cal = calendarMonthKey.value || budgetStore.monthKey || ''
  if (isPayCycleMode.value) {
    const pk =
      String(budgetStore.period?.key ?? '').trim()
      || `${budgetStore.period?.startDate ?? ''}_${budgetStore.period?.endDate ?? ''}`
    return `pay:${pk}|cal:${cal}`
  }
  return `month:${budgetStore.monthKey || cal}|cal:${cal}`
})

const budgetDayContentKey = computed(() => (
  selectedDateKey.value ? `day:${selectedDateKey.value}` : 'day:none'
))

function goBudgetPreviousPeriod() {
  markPeriodShift(-1)
  void budgetStore.goPreviousPeriod()
}

function goBudgetNextPeriod() {
  markPeriodShift(1)
  void budgetStore.goNextPeriod()
}

function goBudgetCurrentPeriod() {
  markPeriodShiftNeutral()
  void budgetStore.loadCurrentPeriod()
}

function pickMonth(monthKey) {
  if (!monthKey) return
  markPeriodShiftNeutral()
  calendarMonthKey.value = monthKey
  if (monthKey !== budgetStore.monthKey) budgetStore.loadMonth(monthKey)
}

function shiftCalendarMonth(delta) {
  const step = Number(delta)
  if (!Number.isFinite(step) || step === 0) return
  markPeriodShift(step)
  const next = shiftBudgetMonthKey(calendarMonthKey.value || budgetStore.monthKey, step)
  if (!next) return
  calendarMonthKey.value = next
  if (!isPayCycleMode.value) {
    void budgetStore.loadMonth(next)
  }
}

function openDayDetail(dayKey) {
  if (!dayKey) return
  const prev = selectedDateKey.value
  if (prev && prev !== dayKey) {
    markDayShift(dayKey > prev ? 1 : dayKey < prev ? -1 : 0)
  } else {
    markDayShiftNeutral()
  }
  selectedDateKey.value = dayKey
}

function closeDayDetail() {
  markDayShiftNeutral()
  selectedDateKey.value = ''
}

function refreshCurrentBudgetPeriod() {
  void budgetStore.loadCurrentPeriod()
}

onMounted(() => {
  refreshCurrentBudgetPeriod()
  syncCalendarMonthToPeriod()
  if (typeof window === 'undefined') return
  window.addEventListener(APP_BUDGET_PERIOD_SYNC_EVENT, refreshCurrentBudgetPeriod)
})

onUnmounted(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener(APP_BUDGET_PERIOD_SYNC_EVENT, refreshCurrentBudgetPeriod)
})

async function loadMonthTransactions() {
  const ledgerId = ledgerStore.activeLedgerId
  const monthKey = calendarMonthKey.value
  if (!ledgerId || !monthKey) {
    monthTransactions.value = []
    return
  }
  try {
    monthTransactions.value = await listTransactionsForCalendarMonth(ledgerId, monthKey)
  } catch {
    monthTransactions.value = []
  }
}

function categoryName(categoryId) {
  return categoryStore.categories.find((category) => category.id === categoryId)?.name
    ?? t('budgeting.deleted_category')
}

function categoryIcon(categoryId) {
  const icon = categoryStore.categories.find((category) => category.id === categoryId)?.icon
  return normalizeFaIcon(icon, defaultCategoryExpenseIcon)
}

function itemSpentMinorForItem(item) {
  return itemDisplaySpentMinor(item, budgetStore.spentMap)
}

function itemBudgetMinor(item) {
  return itemDisplayBudgetMinor(item, budgetStore.containers)
}

function itemRemainMinor(item) {
  return itemDisplayRemainMinor(item, budgetStore.spentMap, budgetStore.containers)
}

function txLabel(tx) {
  const directName = String(tx?.category_name ?? '').trim()
  if (directName) return directName
  return categoryName(tx?.category_id)
}

function txIcon(tx) {
  const directIcon = String(tx?.category_icon ?? '').trim()
  if (directIcon) return normalizeFaIcon(directIcon, defaultCategoryExpenseIcon)
  return categoryIcon(tx?.category_id)
}

function openTx(txId) {
  if (!txId) return
  void router.push({ name: 'transaction-about', params: { id: txId } })
}

function openItemDetail(item) {
  detailItem.value = item
  isItemDetailOpen.value = true
}

function closeItemDetail() {
  isItemDetailOpen.value = false
  detailItem.value = null
}

function goSettings(query = {}) {
  void router.push({ path: '/budget/settings', query })
}

function editDetailItem() {
  const itemId = String(detailItem.value?.id ?? '').trim()
  closeItemDetail()
  if (!itemId) {
    goSettings()
    return
  }
  goSettings({ focus: 'item', id: itemId })
}

function openPool(poolId) {
  const id = String(poolId ?? '').trim()
  if (!id) return
  void router.push({ name: 'budget-pool', params: { id } })
}

function dateKeyFromIso(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return dateKeyForLedgerTimeZone(ledgerStore.activeLedger?.timezone, date)
}

function formatMajor(amountMinor) {
  const minor = Number(amountMinor)
  if (!Number.isFinite(minor)) return ''
  const hasFraction = Math.abs(minor) % 100 !== 0
  return new Intl.NumberFormat(resolveIntlLocale(locale.value), {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(minor / 100)
}
</script>

<style scoped>
.panel {
  padding: 14px;
}
h2, h3 {
  margin: 0;
}
.page-title {
  font-size: 24px;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.icon-btn {
  min-width: 42px;
}
.stat {
  margin-top: 10px;
  gap: 12px;
}
.stat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.stat-cell {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.stat-cell .muted {
  font-size: 11px;
}
.remain-over,
.stat.month-over .remain-over {
  color: var(--danger, #d14343);
}
.period-copy,
.today-copy {
  margin: 4px 0 0;
  font-size: 12px;
}
.period-nav-row {
  display: flex;
  flex-wrap: nowrap;
  width: 100%;
  margin: 10px 0 4px;
}
.period-nav-row .btn {
  flex: 1 1 0;
  white-space: nowrap;
}
.budget-period-body,
.budget-day-body {
  display: grid;
  gap: 12px;
}
.budget-hero {
  display: flex;
  align-items: center;
  gap: 16px;
}

.budget-ring {
  --ring: 0%;
  flex: 0 0 auto;
  width: 84px;
  height: 84px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: conic-gradient(var(--primary) var(--ring), color-mix(in srgb, var(--border) 80%, transparent) 0);
}

.budget-ring.over {
  background: conic-gradient(var(--danger, #f87171) 100%, transparent 0);
}

.budget-ring span {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--card);
  font-size: 15px;
  font-weight: 700;
}

.budget-hero-text {
  display: grid;
  gap: 2px;
  min-width: 0;
  font-size: 26px;
  font-weight: 700;
}

.budget-hero-text small {
  font-size: 12px;
  font-weight: 500;
}

.today-allowance {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin: 10px 0 0;
  padding-top: 10px;
  border-top: 1px solid var(--border);
  font-weight: 650;
}

.reserved-note {
  margin: 4px 0 0;
  font-size: 12px;
}

.view-toggle .btn {
  flex: 1 1 0;
  min-width: 0;
}

.view-toggle {
  margin: 12px 0 8px;
  gap: 8px;
}
.breakdown-list,
.tx-list {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.breakdown-item,
.tx-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.tx-item {
  cursor: pointer;
}
.row-icon-wrap {
  width: 22px;
  display: flex;
  justify-content: center;
  flex-shrink: 0;
}
.tx-main {
  flex: 1;
  min-width: 0;
}
.detail-sheet-body {
  gap: 12px;
}
.detail-block {
  display: grid;
  gap: 4px;
}
.detail-row-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
</style>
