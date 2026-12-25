<script setup lang="ts">
import { formatDate, formatTime, KButton, KCard, KEmptyState, KPagination } from '@kite-post/ui'
import { ArrowLeftRight } from '@lucide/vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import { transfers } from '@/api'
import PageTitle from '@/components/PageTitle.vue'
import QueryState from '@/components/QueryState.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { shortIban } from '@/lib/iban'
import { categoryLabel, transferLabel } from '@/lib/labels'
import { describeRate, formatMoney, toMinor } from '@/lib/money'
import { useQuery } from '@/lib/query'

const SIZE = 20
const router = useRouter()
const page = ref(1)
const { data, error, loading, reload } = useQuery(
  () => transfers.list({ page: page.value - 1, size: SIZE }),
  [page],
)
</script>

<template>
  <div>
    <PageTitle title="Перекази" description="Усі ваші перекази, зокрема відхилені.">
      <template #actions>
        <KButton variant="primary" @click="router.push('/transfers/new')">Новий переказ</KButton>
      </template>
    </PageTitle>
    <QueryState :ready="!!data" :error="error" :loading="loading" @retry="reload">
      <KEmptyState
        v-if="!data?.total"
        :icon="ArrowLeftRight"
        title="Тут з’являться ваші перекази"
        description="Клієнтам Kite і між своїми рахунками — без комісії."
      />
      <template v-else>
        <KCard>
          <ul class="m-0 list-none divide-y divide-line p-0">
            <li
              v-for="t in data.items"
              :key="t.id"
              class="flex flex-wrap items-start gap-x-6 gap-y-2 px-4 py-4 sm:px-6"
            >
              <div class="min-w-48 grow">
                <p class="m-0 font-medium">{{ categoryLabel[t.kind] }} {{ shortIban(t.toIban) }}</p>
                <p class="m-0 text-body-sm text-fg-muted">
                  {{ formatDate(t.createdAt) }} о {{ formatTime(t.createdAt) }}, з рахунку
                  {{ shortIban(t.fromIban) }}
                </p>
                <p v-if="t.purpose" class="m-0 text-body-sm">{{ t.purpose }}</p>
                <p v-if="t.rejectionReason" class="m-0 text-body-sm text-danger-text">
                  {{ t.rejectionReason }}
                </p>
              </div>
              <div class="kite-num ml-auto grid justify-items-end gap-1">
                <span class="font-semibold">{{ formatMoney(t.amount) }}</span>
                <span v-if="t.rate" class="text-body-sm text-fg-muted">
                  → {{ formatMoney(t.received) }} ({{
                    describeRate(t.rate, t.amount.currency, t.received.currency)
                  }})
                </span>
                <span v-if="toMinor(t.fee.amount)" class="text-body-sm text-fg-muted">
                  комісія {{ formatMoney(t.fee) }}
                </span>
                <StatusBadge :label="transferLabel[t.status]" />
              </div>
            </li>
          </ul>
        </KCard>
        <KPagination
          v-if="data.total > SIZE"
          v-model:page="page"
          class="mt-4"
          :page-size="SIZE"
          :page-sizes="false"
          :total="data.total"
        />
      </template>
    </QueryState>
  </div>
</template>
