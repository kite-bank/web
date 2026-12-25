<script setup lang="ts">
import { KIcon } from '@kite-post/ui'
import { ChevronRight } from '@lucide/vue'

import type { Account } from '@/api/types'
import { formatIban, shortIban } from '@/lib/iban'
import { accountLabel } from '@/lib/labels'
import { CURRENCY_NAME, formatMoney } from '@/lib/money'

import CurrencyMark from './CurrencyMark.vue'
import StatusBadge from './StatusBadge.vue'

defineProps<{ account: Account }>()
</script>

<template>
  <li>
    <RouterLink
      :to="`/accounts/${account.id}`"
      class="flex items-center gap-3 rounded-sm px-4 py-3 text-fg no-underline transition-colors hover:bg-surface-hover sm:px-6"
    >
      <CurrencyMark :currency="account.currency" />
      <span class="min-w-0 grow">
        <span class="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
          {{ CURRENCY_NAME[account.currency] }}
          <StatusBadge v-if="account.status !== 'OPEN'" :label="accountLabel[account.status]" />
        </span>
        <span class="block text-body-sm text-fg-muted" :title="formatIban(account.iban)">
          {{ shortIban(account.iban) }}
        </span>
      </span>
      <span class="kite-num shrink-0 text-right">
        <span class="block font-semibold">{{ formatMoney(account.balance) }}</span>
        <span
          v-if="account.availableBalance.amount !== account.balance.amount"
          class="block text-caption text-fg-muted"
        >
          <span class="block sm:inline">доступно</span> {{ formatMoney(account.availableBalance) }}
        </span>
      </span>
      <KIcon :icon="ChevronRight" size="sm" class="text-fg-muted" />
    </RouterLink>
  </li>
</template>
