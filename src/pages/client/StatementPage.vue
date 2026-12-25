<script setup lang="ts">
import {
  KButton,
  KCard,
  KDateRangePicker,
  KEmptyState,
  KField,
  KPagination,
  KSearchInput,
  KSelect,
  useToast,
  type IsoRange,
} from '@kite-post/ui'
import { Download } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { accounts, statements } from '@/api'
import { errorText } from '@/api/http'
import type { StatementQuery } from '@/api/types'
import FlowChart from '@/components/FlowChart.vue'
import OperationList from '@/components/OperationList.vue'
import PageTitle from '@/components/PageTitle.vue'
import QueryState from '@/components/QueryState.vue'
import { shortIban } from '@/lib/iban'
import { categoryLabel } from '@/lib/labels'
import { CURRENCY_NAME, formatMoney, toMinor } from '@/lib/money'
import { useQuery } from '@/lib/query'

const SIZE = 25
const route = useRoute()
const toast = useToast()
const list = useQuery(() => accounts.list())

const accountId = ref<string | null>(null)
const range = ref<IsoRange | null>(null)
const direction = ref<string | null>(null)
const typed = ref('')
const query = ref('')
const page = ref(1)
watch(list.data, (all) => {
  if (!all || accountId.value) return
  accountId.value = (all.find((a) => a.id === route.query.account) ?? all[0])?.id ?? null
})

const filter = computed<StatementQuery>(() => ({
  accountId: accountId.value ?? '',
  ...(range.value ? { from: range.value.start, to: range.value.end } : {}),
  ...(direction.value ? { direction: direction.value as 'IN' | 'OUT' } : {}),
  ...(query.value ? { query: query.value } : {}),
}))
// Новий фільтр починає з першої сторінки, інакше можна опинитися за межами результату.
watch(filter, () => (page.value = 1), { flush: 'sync' })
const statement = useQuery(
  async () =>
    accountId.value ? statements.get({ ...filter.value, page: page.value - 1, size: SIZE }) : null,
  [filter, page],
)
const analytics = useQuery(
  async () => (accountId.value ? statements.analytics(accountId.value) : null),
  [accountId],
)
const totalExpenses = computed(() =>
  (analytics.data.value?.expenses ?? []).reduce((n, e) => n + toMinor(e.amount), 0),
)

const exporting = ref(false)
async function download() {
  exporting.value = true
  try {
    const url = URL.createObjectURL(await statements.export(filter.value, 'csv'))
    const link = document.createElement('a')
    link.href = url
    link.download = 'kite-statement.csv'
    link.click()
    URL.revokeObjectURL(url)
  } catch (e) {
    toast.danger('Не вдалося завантажити виписку', { description: errorText(e) })
  } finally {
    exporting.value = false
  }
}
function reset() {
  range.value = null
  direction.value = null
  typed.value = ''
  query.value = ''
}
</script>

<template>
  <div>
    <PageTitle title="Виписка">
      <template v-if="accountId" #actions>
        <KButton :loading="exporting" @click="download">
          <template #leading><Download :size="20" /></template>
          Завантажити CSV
        </KButton>
      </template>
    </PageTitle>
    <QueryState
      :ready="!!list.data.value"
      :error="list.error.value"
      :loading="list.loading.value"
      @retry="list.reload"
    >
      <KEmptyState
        v-if="!list.data.value?.length"
        title="Виписки ще немає"
        description="Вона з’явиться, щойно ви відкриєте рахунок."
      />
      <div v-else class="grid gap-8">
        <KField label="Рахунок" class="max-w-[24rem]">
          <KSelect
            v-model="accountId"
            :options="
              list.data.value.map((a) => ({
                value: a.id,
                label: `${CURRENCY_NAME[a.currency]} ${shortIban(a.iban)}`,
                description: formatMoney(a.balance),
              }))
            "
          />
        </KField>

        <div
          v-if="analytics.data.value"
          class="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
        >
          <KCard>
            <section class="grid gap-4 p-4 sm:p-6" aria-labelledby="flow">
              <h2 id="flow" class="m-0 font-display text-h3">Рух за пів року</h2>
              <FlowChart :data="analytics.data.value" />
            </section>
          </KCard>
          <KCard>
            <section class="grid gap-4 p-4 sm:p-6" aria-labelledby="spend">
              <h2 id="spend" class="m-0 font-display text-h3">На що йдуть гроші</h2>
              <p v-if="!totalExpenses" class="m-0 text-fg-muted">За пів року витрат не було.</p>
              <ul v-else class="m-0 grid list-none gap-4 p-0">
                <li v-for="e in analytics.data.value.expenses" :key="e.category" class="grid gap-1">
                  <span class="kite-num flex justify-between gap-4 text-body-sm">
                    <span>{{ categoryLabel[e.category] }}</span>
                    <span class="font-semibold">{{
                      formatMoney({ amount: e.amount, currency: analytics.data.value!.currency })
                    }}</span>
                  </span>
                  <span class="h-2 overflow-hidden rounded-xs bg-surface-active" aria-hidden="true">
                    <span
                      class="share block h-full rounded-xs"
                      :style="{ width: `${(toMinor(e.amount) / totalExpenses) * 100}%` }"
                    />
                  </span>
                </li>
              </ul>
            </section>
          </KCard>
        </div>

        <section aria-labelledby="ops" class="grid gap-4">
          <h2 id="ops" class="m-0 font-display text-h3">Операції</h2>
          <div class="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)]">
            <KSearchInput
              v-model="typed"
              label="Пошук операцій"
              placeholder="Назва або призначення"
              @search="(q: string) => (query = q.trim())"
              @clear="query = ''"
            />
            <KDateRangePicker v-model="range" clearable aria-label="Період" />
            <KSelect
              v-model="direction"
              clearable
              placeholder="Усі операції"
              aria-label="Напрямок"
              :options="[
                { value: 'IN', label: 'Надходження' },
                { value: 'OUT', label: 'Витрати' },
              ]"
            />
          </div>
          <QueryState
            :ready="!!statement.data.value"
            :error="statement.error.value"
            :loading="statement.loading.value"
            @retry="statement.reload"
          >
            <template v-if="statement.data.value">
              <dl class="kite-num m-0 grid grid-cols-2 gap-4 text-body-sm lg:grid-cols-4">
                <div
                  v-for="[label, value] in [
                    ['На початок періоду', statement.data.value.opening],
                    ['Надійшло', statement.data.value.income],
                    ['Витрачено', statement.data.value.expense],
                    ['На кінець періоду', statement.data.value.closing],
                  ] as const"
                  :key="label"
                >
                  <dt class="text-fg-muted">{{ label }}</dt>
                  <dd class="m-0 text-body font-semibold">{{ formatMoney(value) }}</dd>
                </div>
              </dl>
              <KCard :class="statement.loading.value ? 'opacity-60' : ''">
                <OperationList
                  v-if="statement.data.value.items.length"
                  :lines="statement.data.value.items"
                />
                <KEmptyState
                  v-else
                  kind="no-results"
                  title="За цими фільтрами нічого немає"
                  description="Змініть період або пошук."
                  @reset="reset"
                />
              </KCard>
              <KPagination
                v-if="statement.data.value.total > SIZE"
                v-model:page="page"
                :page-size="SIZE"
                :page-sizes="false"
                :total="statement.data.value.total"
              />
            </template>
          </QueryState>
        </section>
      </div>
    </QueryState>
  </div>
</template>

<style scoped>
.share {
  background: var(--kite-amber-600);
}
</style>
