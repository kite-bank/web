<script setup lang="ts">
withDefaults(defineProps<{ compact?: boolean; to?: string }>(), { to: '/' })
</script>

<template>
  <RouterLink
    :to="to"
    class="flex items-center gap-2 rounded-sm text-fg no-underline"
    aria-label="Kite Bank, на головну"
  >
    <img src="/logo.svg" alt="" class="size-8 shrink-0" />
    <span v-if="!compact" class="font-display text-h4 font-semibold whitespace-nowrap">
      Kite Bank
    </span>
  </RouterLink>
</template>
