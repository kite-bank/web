<script setup lang="ts">
import {
  formatDate,
  KAlert,
  KButton,
  KCard,
  KDescriptionItem,
  KDescriptionList,
  KField,
  KInput,
  KPhoneInput,
  useToast,
} from '@kite-post/ui'
import { reactive, ref, watch } from 'vue'

import { customers } from '@/api'
import { ApiError, errorText } from '@/api/http'
import PageTitle from '@/components/PageTitle.vue'
import QueryState from '@/components/QueryState.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { kycLabel } from '@/lib/labels'
import { useProfile } from '@/lib/profile'

const { data, error: loadError, loading, reload } = useProfile()
const toast = useToast()
const form = reactive({ firstName: '', lastName: '' })
const phone = ref<string | null>(null)
const errors = ref<Record<string, string>>({})
const error = ref<string | null>(null)
const pending = ref(false)

watch(
  data,
  (c) => {
    if (!c) return
    form.firstName = c.firstName
    form.lastName = c.lastName
    phone.value = c.phone
  },
  { immediate: true },
)

async function save() {
  errors.value = {
    ...(form.firstName.trim() ? {} : { firstName: 'Вкажіть ім’я' }),
    ...(form.lastName.trim() ? {} : { lastName: 'Вкажіть прізвище' }),
    ...(phone.value ? {} : { phone: 'Вкажіть телефон повністю: +380 67 123 45 67' }),
  }
  error.value = null
  if (pending.value || Object.keys(errors.value).length) return
  pending.value = true
  try {
    data.value = await customers.updateMe({ ...form, phone: phone.value! })
    toast.success('Зміни збережено')
  } catch (e) {
    error.value = errorText(e)
    if (e instanceof ApiError) errors.value = e.fields
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-form">
    <PageTitle title="Профіль" />
    <QueryState :ready="!!data" :error="loadError" :loading="loading" @retry="reload">
      <div v-if="data" class="grid gap-6">
        <KCard>
          <KDescriptionList class="p-6">
            <KDescriptionItem label="Верифікація"
              ><StatusBadge :label="kycLabel[data.kycStatus]"
            /></KDescriptionItem>
            <KDescriptionItem label="Email" :value="data.email" />
            <KDescriptionItem label="Дата народження" :value="formatDate(data.birthDate)" />
            <KDescriptionItem label="Клієнт з" :value="formatDate(data.registeredAt)" />
          </KDescriptionList>
        </KCard>
        <KCard>
          <form class="grid gap-4 p-6" novalidate @submit.prevent="save">
            <h2 class="m-0 font-display text-h3">Контактні дані</h2>
            <KAlert v-if="error" tone="danger" live="assertive">{{ error }}</KAlert>
            <div class="grid gap-4 md:grid-cols-2">
              <KField label="Ім’я" :error="errors.firstName ?? null"
                ><KInput v-model="form.firstName" autocomplete="given-name"
              /></KField>
              <KField label="Прізвище" :error="errors.lastName ?? null"
                ><KInput v-model="form.lastName" autocomplete="family-name"
              /></KField>
            </div>
            <KField label="Телефон" :error="errors.phone ?? null"
              ><KPhoneInput v-model="phone"
            /></KField>
            <KButton type="submit" variant="primary" class="w-fit" :loading="pending"
              >Зберегти зміни</KButton
            >
          </form>
        </KCard>
      </div>
    </QueryState>
  </div>
</template>
