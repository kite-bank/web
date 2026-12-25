<script setup lang="ts">
import { KIcon } from '@kite-post/ui'
import { Snowflake } from '@lucide/vue'

import type { CardStatus } from '@/api/types'

/** Вигляд картки: змій із логотипа. Завжди темна — як пластик, а не як тема застосунку. */
defineProps<{ pan: string; expires: string; status: CardStatus }>()
</script>

<template>
  <div
    data-theme="dark"
    class="relative isolate flex aspect-[1.586] w-full max-w-[22rem] flex-col justify-between overflow-hidden rounded-lg bg-surface p-5 text-fg"
    :class="status !== 'ACTIVE' && 'saturate-50'"
  >
    <svg
      viewBox="0 0 200 200"
      class="absolute -top-[42%] -right-[14%] -z-10 h-[125%] max-w-none"
      aria-hidden="true"
    >
      <path d="M130 10 L205 100 L130 190 L55 100 Z" fill="var(--kite-color-primary)" />
      <path
        d="M130 10 V190 M55 100 H205"
        stroke="var(--kite-color-surface)"
        stroke-width="2"
        opacity="0.5"
      />
    </svg>
    <span class="font-display text-h4 font-semibold">Kite</span>
    <div class="grid gap-1">
      <span
        v-if="status === 'FROZEN'"
        class="flex w-fit items-center gap-1 rounded-full bg-surface py-1 pr-3 pl-2 text-label"
      >
        <KIcon :icon="Snowflake" size="sm" /> Заморожена
      </span>
      <span class="font-mono text-body whitespace-nowrap">
        {{ pan }}
      </span>
      <span class="kite-num text-body-sm">до {{ expires }}</span>
    </div>
  </div>
</template>
