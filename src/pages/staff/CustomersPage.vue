<script setup lang="ts">
import {
  formatDate,
  formatPhone,
  KAppShellPageHeader,
  KCard,
  KEmptyState,
  KPagination,
  KSearchInput,
  KSelect,
  KTable,
  KTableBody,
  KTableCell,
  KTableHead,
  KTableHeader,
  KTableRow,
} from '@kite-post/ui'
import { ref, watch } from 'vue'

import { customers } from '@/api'
import type { AccessStatus, KycStatus } from '@/api/types'
import QueryState from '@/components/QueryState.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { accessLabel, kycLabel } from '@/lib/labels'
import { useQuery } from '@/lib/query'

const SIZE = 25
const typed = ref('')
const query = ref('')
const kyc = ref<string | null>(null)
const access = ref<string | null>(null)
const page = ref(1)
watch([query, kyc, access], () => (page.value = 1), { flush: 'sync' })
const { data, error, loading, reload } = useQuery(
  () =>
    customers.search({
      query: query.value,
      kyc: kyc.value as KycStatus | null,
      access: access.value as AccessStatus | null,
      page: page.value - 1,
      size: SIZE,
    }),
  [query, kyc, access, page],
)
const options = (labels: Record<string, { text: string }>) =>
  Object.entries(labels).map(([value, l]) => ({ value, label: l.text }))
function reset() {
  typed.value = ''
  query.value = ''
  kyc.value = null
  access.value = null
}
</script>

<template>
  <div>
    <KAppShellPageHeader
      title="Клієнти"
      description="Кожен перегляд профілю записується в журнал дій."
    />
    <div class="mb-4 grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <KSearchInput
        v-model="typed"
        shortcut="/"
        label="Пошук клієнта"
        placeholder="Ім’я, email або телефон"
        @search="(q: string) => (query = q.trim())"
        @clear="query = ''"
      />
      <KSelect
        v-model="kyc"
        clearable
        placeholder="Будь-який KYC"
        aria-label="KYC"
        :options="options(kycLabel)"
      />
      <KSelect
        v-model="access"
        clearable
        placeholder="Будь-який доступ"
        aria-label="Доступ"
        :options="options(accessLabel)"
      />
    </div>
    <KCard>
      <QueryState :ready="!!data" :error="error" :loading="loading" @retry="reload">
        <KEmptyState
          v-if="!data?.total"
          kind="no-results"
          title="Клієнтів не знайдено"
          description="Перевірте написання або змініть фільтри."
          @reset="reset"
        />
        <KTable v-else aria-label="Клієнти">
          <KTableHeader>
            <KTableRow>
              <KTableHead>Клієнт</KTableHead><KTableHead>Телефон</KTableHead
              ><KTableHead>KYC</KTableHead><KTableHead>Доступ</KTableHead
              ><KTableHead>Зареєстровано</KTableHead>
            </KTableRow>
          </KTableHeader>
          <KTableBody>
            <KTableRow v-for="c in data.items" :key="c.id">
              <KTableCell>
                <RouterLink :to="`/staff/customers/${c.id}`" class="font-medium text-fg-link"
                  >{{ c.firstName }} {{ c.lastName }}</RouterLink
                >
                <span class="block text-caption text-fg-muted">{{ c.email }}</span>
              </KTableCell>
              <KTableCell class="kite-num whitespace-nowrap">{{ formatPhone(c.phone) }}</KTableCell>
              <KTableCell><StatusBadge :label="kycLabel[c.kycStatus]" /></KTableCell>
              <KTableCell><StatusBadge :label="accessLabel[c.accessStatus]" /></KTableCell>
              <KTableCell class="kite-num">{{ formatDate(c.registeredAt, 'short') }}</KTableCell>
            </KTableRow>
          </KTableBody>
        </KTable>
      </QueryState>
    </KCard>
    <KPagination
      v-if="data && data.total > SIZE"
      v-model:page="page"
      class="mt-4"
      :page-size="SIZE"
      :page-sizes="false"
      :total="data.total"
    />
  </div>
</template>
