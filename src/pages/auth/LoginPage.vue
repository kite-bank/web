<script setup lang="ts">
import { KAlert, KButton, KField, KInput, KLink } from '@kite-post/ui'
import { onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { ApiError, errorText } from '@/api/http'
import AuthLayout from '@/layouts/AuthLayout.vue'
import { useSession } from '@/lib/session'
import { homeFor, safeNext } from '@/router'

const route = useRoute()
const router = useRouter()
const { login, user } = useSession()

const email = ref('')
const password = ref('')
const pending = ref(false)
const submitted = ref(false)
const error = ref<string | null>(null)
const lockedFor = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
onBeforeUnmount(() => clearInterval(timer))

function lock(seconds: number) {
  lockedFor.value = seconds
  clearInterval(timer)
  timer = setInterval(() => {
    if (--lockedFor.value <= 0) {
      clearInterval(timer)
      error.value = null
    }
  }, 1000)
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

async function submit() {
  submitted.value = true
  if (!email.value.trim() || !password.value || pending.value) return
  pending.value = true
  error.value = null
  try {
    await login(email.value.trim(), password.value)
    const role = user.value!.role
    const next = safeNext(route.query.next)
    await router.replace(
      next && next.startsWith('/staff') === (role !== 'CLIENT') ? next : homeFor(role),
    )
  } catch (e) {
    error.value = errorText(e)
    if (e instanceof ApiError && e.status === 429) lock(e.retryAfter ?? 60)
  } finally {
    pending.value = false
  }
}

const demo = import.meta.env.DEV && import.meta.env.VITE_API !== 'real'
const demoUsers = [
  ['olena@example.com', 'клієнтка з рахунками'],
  ['iryna@example.com', 'ще без верифікації'],
  ['operator@kite.example', 'оператор'],
  ['admin@kite.example', 'адміністратор'],
] as const
async function fillDemo(address: string) {
  email.value = address
  password.value = (await import('@/mocks/bank')).DEMO_PASSWORD
  await submit()
}
</script>

<template>
  <AuthLayout title="Вхід" description="Рахунки, перекази й картки в одному місці.">
    <KAlert v-if="error" tone="danger" live="assertive">
      {{ error }}<template v-if="lockedFor > 0">. Залишилось {{ clock(lockedFor) }}</template>
    </KAlert>
    <KAlert v-else-if="route.query.expired" tone="info">
      Сеанс завершився. Увійдіть ще раз, щоб продовжити.
    </KAlert>
    <form class="grid gap-4" novalidate @submit.prevent="submit">
      <KField label="Email" :error="submitted && !email.trim() ? 'Вкажіть email' : null">
        <KInput
          v-model="email"
          type="email"
          autocomplete="username"
          placeholder="name@example.com"
        />
      </KField>
      <KField label="Пароль" :error="submitted && !password ? 'Вкажіть пароль' : null">
        <KInput v-model="password" type="password" autocomplete="current-password" />
      </KField>
      <KButton
        type="submit"
        variant="primary"
        size="lg"
        block
        :loading="pending"
        :disabled="lockedFor > 0"
      >
        Увійти
      </KButton>
    </form>
    <p class="m-0">Ще не клієнт? <KLink to="/register">Зареєструватися</KLink></p>

    <section v-if="demo" class="grid gap-2 rounded-md bg-bg-subtle p-4">
      <h2 class="m-0 text-label">Демо-вхід</h2>
      <button
        v-for="[address, who] in demoUsers"
        :key="address"
        type="button"
        class="flex min-h-10 cursor-pointer flex-wrap items-center justify-between gap-x-3 rounded-sm border-0 bg-transparent px-2 text-left text-body-sm text-fg hover:bg-surface-active"
        @click="fillDemo(address)"
      >
        <span class="font-medium">{{ address }}</span>
        <span class="text-fg-muted">{{ who }}</span>
      </button>
    </section>
  </AuthLayout>
</template>
