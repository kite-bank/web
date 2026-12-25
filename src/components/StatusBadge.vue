<script setup lang="ts">
import { KBadge } from '@kite-post/ui'

import type { StatusLabel } from '@/lib/labels'

defineProps<{ label: StatusLabel }>()
</script>

<template>
  <KBadge :tone="label.tone" :icon="label.icon">{{ label.text }}</KBadge>
</template>
