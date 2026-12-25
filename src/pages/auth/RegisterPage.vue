<script setup lang="ts">
import { KAlert, KButton, KDatePicker, KField, KInput, KLink, KPhoneInput } from '@kite-post/ui'
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { customers } from '@/api'
import { ApiError, errorText } from '@/api/http'
import AuthLayout from '@/layouts/AuthLayout.vue'
import { useSession } from '@/lib/session'

const router = useRouter()
const { login } = useSession()

const form = reactive({ email: '', password: '', firstName: '', lastName: '' })
const phone = ref<string | null>(null)
const birthDate = ref<string | null>(null)
const errors = ref<Record<string, string>>({})
const error = ref<string | null>(null)
const pending = ref(false)

function isAdult(date: string) {
  const limit = new Date()
  limit.setFullYear(limit.getFullYear() - 18)
  return new Date(`${date}T00:00:00`) <= limit
}
/** Ті самі правила, що на бекенді (CA-1): тут — щоб показати помилки одразу. */
function validate() {
  const e: Record<string, string> = {}
  if (!form.firstName.trim()) e.firstName = 'Вкажіть ім’я'
  if (!form.lastName.trim()) e.lastName = 'Вкажіть прізвище'
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim()))
    e.email = 'Вкажіть email у форматі name@example.com'
  if (!phone.value) e.phone = 'Вкажіть телефон повністю: +380 67 123 45 67'
  if (!birthDate.value) e.birthDate = 'Вкажіть дату народження'
  else if (!isAdult(birthDate.value)) e.birthDate = 'Клієнтом можна стати з 18 років'
  if (form.password.length < 10) e.password = 'Щонайменше 10 символів'
  errors.value = e
  return !Object.keys(e).length
}

async function submit() {
  error.value = null
  if (pending.value || !validate()) return
  pending.value = true
  try {
    await customers.register({ ...form, phone: phone.value!, birthDate: birthDate.value! })
  } catch (e) {
    error.value = errorText(e)
    if (e instanceof ApiError) errors.value = e.fields
    pending.value = false
    return
  }
  // Клієнт уже створений: якщо сам вхід не вдався, реєструватися вдруге не треба.
  try {
    await login(form.email, form.password)
    await router.replace('/')
  } catch {
    await router.replace('/login')
  }
}
</script>

<template>
  <AuthLayout
    title="Стати клієнтом"
    description="Після реєстрації перевіримо ваші дані й відкриємо доступ до рахунків."
  >
    <KAlert v-if="error" tone="danger" live="assertive">{{ error }}</KAlert>
    <form class="grid gap-4" novalidate @submit.prevent="submit">
      <div class="grid gap-4 md:grid-cols-2">
        <KField label="Ім’я" :error="errors.firstName ?? null">
          <KInput v-model="form.firstName" autocomplete="given-name" />
        </KField>
        <KField label="Прізвище" :error="errors.lastName ?? null">
          <KInput v-model="form.lastName" autocomplete="family-name" />
        </KField>
      </div>
      <KField label="Дата народження" :error="errors.birthDate ?? null">
        <KDatePicker v-model="birthDate" :calendar="false" />
      </KField>
      <KField label="Телефон" :error="errors.phone ?? null">
        <KPhoneInput v-model="phone" />
      </KField>
      <KField label="Email" :error="errors.email ?? null">
        <KInput
          v-model="form.email"
          type="email"
          autocomplete="username"
          placeholder="name@example.com"
        />
      </KField>
      <KField label="Пароль" hint="Щонайменше 10 символів" :error="errors.password ?? null">
        <KInput v-model="form.password" type="password" autocomplete="new-password" />
      </KField>
      <KButton type="submit" variant="primary" size="lg" block :loading="pending">
        Зареєструватися
      </KButton>
    </form>
    <p class="m-0">Уже клієнт? <KLink to="/login">Увійти</KLink></p>
  </AuthLayout>
</template>
