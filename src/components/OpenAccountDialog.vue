<script setup lang="ts">
import {
  KAlert,
  KButton,
  KDialog,
  KDialogBody,
  KDialogFooter,
  KRadioGroup,
  useToast,
} from '@kite-post/ui'
import { ref, watch } from 'vue'

import { accounts } from '@/api'
import type { Currency } from '@/api/types'
import { useAction } from '@/lib/query'

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ opened: [] }>()
const toast = useToast()
const currency = ref<string | null>('UAH')
const { pending, error, run } = useAction()
watch(open, () => (error.value = null))

const options = [
  { value: 'UAH', label: 'Гривня, UAH', description: 'Для щоденних витрат і переказів' },
  { value: 'USD', label: 'Долар США, USD', description: 'Для заощаджень у доларах' },
  { value: 'EUR', label: 'Євро, EUR', description: 'Для заощаджень у євро' },
]

async function submit() {
  if (!(await run(() => accounts.open(currency.value as Currency)))) return
  open.value = false
  toast.success('Рахунок відкрито', { description: 'IBAN уже готовий приймати гроші' })
  emit('opened')
}
</script>

<template>
  <KDialog
    v-model:open="open"
    title="Відкрити рахунок"
    description="Безкоштовно. Валюту рахунку потім змінити не можна."
  >
    <form @submit.prevent="submit">
      <KDialogBody>
        <div class="grid gap-4">
          <KAlert v-if="error" tone="danger" live="assertive">{{ error }}</KAlert>
          <KRadioGroup v-model="currency" label="Валюта" variant="card" :options="options" />
        </div>
      </KDialogBody>
      <KDialogFooter>
        <KButton @click="open = false">Скасувати</KButton>
        <KButton type="submit" variant="primary" :loading="pending">Відкрити рахунок</KButton>
      </KDialogFooter>
    </form>
  </KDialog>
</template>
