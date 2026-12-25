<script setup lang="ts">
import { KInput } from '@kite-post/ui'

import type { Currency } from '@/api/types'
import { SYMBOL } from '@/lib/money'

/** Сума як текст; у число (копійки) її переводить parseAmount. */
defineProps<{ currency: Currency }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <KInput
    v-model="model"
    size="lg"
    inputmode="decimal"
    autocomplete="off"
    placeholder="0,00"
    :suffix="SYMBOL[currency]"
  />
</template>
