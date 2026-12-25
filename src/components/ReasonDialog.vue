<script setup lang="ts">
import {
  KAlert,
  KButton,
  KDialog,
  KDialogBody,
  KDialogFooter,
  KField,
  KTextarea,
} from '@kite-post/ui'
import { ref, watch } from 'vue'

import { useAction } from '@/lib/query'

export interface ReasonRequest {
  title: string
  description?: string
  confirmLabel: string
  danger?: boolean
  action: (reason: string) => Promise<unknown>
}

/** Дія співробітника: завжди з причиною, яка потрапляє в audit (docs/bank/roles.md, принцип 6). */
const request = defineModel<ReasonRequest | null>({ required: true })
const emit = defineEmits<{ done: [] }>()

const reason = ref('')
const missing = ref(false)
const { pending, error, run } = useAction()
// Під час анімації закриття модель уже null, а заголовок ще видно.
const shown = ref<ReasonRequest | null>(null)
watch(request, (r) => {
  if (!r) return
  shown.value = r
  reason.value = ''
  missing.value = false
  error.value = null
})

async function submit() {
  const current = request.value
  missing.value = !reason.value.trim()
  if (missing.value || !current) return
  if (await run(() => current.action(reason.value.trim()))) {
    request.value = null
    emit('done')
  }
}
</script>

<template>
  <KDialog
    :open="!!request"
    :title="shown?.title ?? ''"
    :description="shown?.description ?? 'Причину побачать у журналі дій.'"
    @update:open="(open: boolean) => !open && (request = null)"
  >
    <form novalidate @submit.prevent="submit">
      <KDialogBody>
        <div class="grid gap-4">
          <KAlert v-if="error" tone="danger" live="assertive">{{ error }}</KAlert>
          <KField label="Причина" :error="missing ? 'Вкажіть причину' : null">
            <KTextarea v-model="reason" :maxlength="500" submit-on-mod-enter />
          </KField>
        </div>
      </KDialogBody>
      <KDialogFooter>
        <KButton @click="request = null">Скасувати</KButton>
        <KButton type="submit" :variant="shown?.danger ? 'danger' : 'primary'" :loading="pending">
          {{ shown?.confirmLabel }}
        </KButton>
      </KDialogFooter>
    </form>
  </KDialog>
</template>
