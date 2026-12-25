<script setup lang="ts">
import {
  formatDate,
  formatTime,
  KEmptyState,
  KPagination,
  KTable,
  KTableBody,
  KTableCell,
  KTableHead,
  KTableHeader,
  KTableRow,
} from '@kite-post/ui'
import { ref, watch } from 'vue'

import { audit } from '@/api'
import { roleLabel } from '@/lib/labels'
import { useQuery } from '@/lib/query'

import QueryState from './QueryState.vue'

const props = defineProps<{ customerId?: string; query?: string }>()
const SIZE = 25
const page = ref(1)
watch(
  () => props.query,
  () => (page.value = 1),
  { flush: 'sync' },
)
const { data, error, loading, reload } = useQuery(
  () =>
    audit.list({
      ...(props.customerId ? { customerId: props.customerId } : {}),
      ...(props.query ? { query: props.query } : {}),
      page: page.value - 1,
      size: SIZE,
    }),
  [page, () => props.query, () => props.customerId],
)
defineExpose({ reload })

const actions: Record<string, string> = {
  LOGIN_LOCKED_OUT: 'Вхід закрито після 5 невдалих спроб',
  STAFF_CREATED: 'Створив співробітника',
  STAFF_BLOCKED: 'Заблокував співробітника',
  STAFF_UNBLOCKED: 'Розблокував співробітника',
  CUSTOMER_REGISTERED: 'Клієнт зареєструвався',
  CUSTOMER_VIEWED: 'Перегляд профілю',
  KYC_VERIFIED: 'KYC підтверджено',
  KYC_REJECTED: 'У KYC відмовлено',
  CUSTOMER_BLOCKED: 'Клієнта заблоковано',
  CUSTOMER_UNBLOCKED: 'Клієнта розблоковано',
  ACCOUNT_OPENED: 'Рахунок відкрито',
  ACCOUNT_FROZEN: 'Рахунок заморожено',
  ACCOUNT_UNFROZEN: 'Рахунок розморожено',
  ACCOUNT_CLOSED: 'Рахунок закрито',
  TEST_INCOMING: 'Тестове поповнення',
  OPERATION_REVERSED: 'Сторно операції',
  TRANSFER_COMPLETED: 'Переказ виконано',
  TRANSFER_REJECTED: 'Переказ відхилено',
  TARIFF_CHANGED: 'Тариф змінено',
  SPREAD_CHANGED: 'Спред змінено',
  CARD_ISSUED: 'Картку випущено',
  CARD_FROZEN: 'Картку заморожено',
  CARD_UNFROZEN: 'Картку розморожено',
  CARD_CLOSED: 'Картку закрито',
}
</script>

<template>
  <QueryState :ready="!!data" :error="error" :loading="loading" @retry="reload">
    <KEmptyState
      v-if="!data?.total"
      size="sm"
      title="Записів немає"
      description="Дії клієнтів і співробітників з’являться тут."
    />
    <template v-else>
      <KTable aria-label="Журнал дій">
        <KTableHeader>
          <KTableRow
            ><KTableHead>Коли</KTableHead><KTableHead>Хто</KTableHead><KTableHead>Дія</KTableHead
            ><KTableHead>Об’єкт</KTableHead><KTableHead>Причина</KTableHead></KTableRow
          >
        </KTableHeader>
        <KTableBody>
          <KTableRow v-for="e in data.items" :key="e.id">
            <KTableCell class="kite-num whitespace-nowrap"
              >{{ formatDate(e.at, 'short') }} {{ formatTime(e.at) }}</KTableCell
            >
            <KTableCell>
              {{ e.actorRole === 'SYSTEM' ? roleLabel.SYSTEM : e.actor }}
              <span v-if="e.actorRole !== 'SYSTEM'" class="block text-caption text-fg-muted">{{
                roleLabel[e.actorRole]
              }}</span>
            </KTableCell>
            <KTableCell>{{ actions[e.action] ?? e.action }}</KTableCell>
            <KTableCell>{{ e.target }}</KTableCell>
            <KTableCell class="max-w-[24rem] whitespace-normal">{{ e.reason ?? '—' }}</KTableCell>
          </KTableRow>
        </KTableBody>
      </KTable>
      <KPagination
        v-if="data.total > SIZE"
        v-model:page="page"
        class="p-4"
        :page-size="SIZE"
        :page-sizes="false"
        :total="data.total"
      />
    </template>
  </QueryState>
</template>
