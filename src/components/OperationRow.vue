<script setup lang="ts">
import { formatTime, KBadge, KIcon } from '@kite-post/ui'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CreditCard,
  Undo2,
  type LucideIcon,
} from '@lucide/vue'
import { computed } from 'vue'

import type { StatementLine } from '@/api/types'
import { formatMoney, toMinor } from '@/lib/money'

const props = defineProps<{ line: StatementLine }>()
defineSlots<{ actions?(): unknown }>()

const incoming = computed(() => toMinor(props.line.amount.amount) > 0)
const icon = computed<LucideIcon>(() => {
  const { category } = props.line
  if (category === 'OWN') return ArrowLeftRight
  if (category === 'CARD') return CreditCard
  if (category === 'REVERSAL') return Undo2
  return incoming.value ? ArrowDownLeft : ArrowUpRight
})
const details = computed(() =>
  [
    formatTime(props.line.postedAt),
    props.line.purpose,
    toMinor(props.line.fee.amount) ? `комісія ${formatMoney(props.line.fee)}` : '',
  ]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <li class="flex items-center gap-3 px-4 py-3 sm:px-6">
    <span
      class="grid size-10 shrink-0 place-items-center rounded-full bg-surface-active text-fg-muted"
    >
      <KIcon :icon="icon" />
    </span>
    <div class="min-w-0 grow">
      <p class="m-0 flex items-center gap-2 font-medium">
        <span class="truncate" :title="line.title">{{ line.title }}</span>
        <KBadge v-if="line.reversed" size="sm">Сторновано</KBadge>
      </p>
      <p class="m-0 truncate text-body-sm text-fg-muted" :title="details">{{ details }}</p>
    </div>
    <div class="kite-num shrink-0 text-right">
      <p class="m-0 font-semibold" :class="incoming && 'text-success-text'">
        {{ formatMoney(line.amount, true) }}
      </p>
      <p class="m-0 text-caption text-fg-muted">
        <span class="sr-only">Баланс після операції: </span>{{ formatMoney(line.balanceAfter) }}
      </p>
    </div>
    <slot name="actions" />
  </li>
</template>
