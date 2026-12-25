<script setup lang="ts">
import { daysAgo, formatDate } from '@kite-post/ui'
import { computed } from 'vue'

import type { StatementLine } from '@/api/types'

import OperationRow from './OperationRow.vue'

const props = defineProps<{ lines: StatementLine[] }>()
defineSlots<{ actions?(props: { line: StatementLine }): unknown }>()

const days = computed(() => {
  const groups = new Map<string, StatementLine[]>()
  for (const line of props.lines) {
    const ago = daysAgo(line.postedAt)
    const day = ago === 0 ? 'Сьогодні' : ago === 1 ? 'Вчора' : formatDate(line.postedAt)
    groups.set(day, [...(groups.get(day) ?? []), line])
  }
  return [...groups]
})
</script>

<template>
  <section v-for="[day, items] in days" :key="day" class="border-t border-line first:border-t-0">
    <h3 class="m-0 px-4 pt-4 pb-1 text-label text-fg-muted sm:px-6">{{ day }}</h3>
    <ul class="m-0 list-none p-0 pb-2">
      <OperationRow v-for="line in items" :key="line.operationId" :line="line">
        <template v-if="$slots.actions" #actions><slot name="actions" :line="line" /></template>
      </OperationRow>
    </ul>
  </section>
</template>
