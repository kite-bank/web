<script setup lang="ts">
import { KEmptyState, KSkeleton } from '@kite-post/ui'

/** Стани завантаження: скелетон лише першого разу, далі старі дані лишаються на екрані. */
withDefaults(
  defineProps<{ ready: boolean; error: string | null; loading: boolean; lines?: number }>(),
  { lines: 4 },
)
defineEmits<{ retry: [] }>()
</script>

<template>
  <KEmptyState
    v-if="error"
    kind="error"
    title="Не вдалося завантажити"
    :description="error"
    :retrying="loading"
    @retry="$emit('retry')"
  />
  <div v-else-if="!ready" class="grid gap-3 p-6" aria-busy="true" aria-label="Завантаження…">
    <KSkeleton v-for="i in lines" :key="i" shape="rect" height="2.5rem" />
  </div>
  <slot v-else />
</template>
