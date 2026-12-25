<script setup lang="ts">
import type { Currency } from '@/api/types'
import { SYMBOL } from '@/lib/money'

defineProps<{ currency: Currency }>()
</script>

<template>
  <span
    aria-hidden="true"
    class="grid size-10 shrink-0 place-items-center rounded-full bg-surface-active text-h4"
    >{{ SYMBOL[currency] }}</span
  >
</template>
