<script lang="ts">
let first = true
</script>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

defineProps<{ title: string; description?: string }>()
defineSlots<{ actions?(): unknown }>()

// Перехід у SPA браузер не оголошує: переводимо фокус на заголовок нової сторінки.
const heading = ref<HTMLElement>()
onMounted(() => {
  if (!first) heading.value?.focus({ preventScroll: true })
  first = false
})
</script>

<template>
  <header class="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div class="grid min-w-0 gap-1">
      <h1 ref="heading" tabindex="-1" class="m-0 font-display text-h2 outline-none lg:text-h1">
        {{ title }}
      </h1>
      <p v-if="description" class="m-0 max-w-[65ch] text-fg-muted">{{ description }}</p>
    </div>
    <div class="flex flex-wrap gap-3"><slot name="actions" /></div>
  </header>
</template>
