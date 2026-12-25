<script setup lang="ts">
import { KAvatar, KDropdownMenu, KIcon, useTheme, type MenuItem } from '@kite-post/ui'
import {
  ArrowLeftRight,
  CreditCard,
  House,
  LogOut,
  ReceiptText,
  UserRound,
  Wallet,
} from '@lucide/vue'
import { computed, provide } from 'vue'
import { useRouter } from 'vue-router'

import { customers } from '@/api'
import AppLogo from '@/components/AppLogo.vue'
import { profileKey } from '@/lib/profile'
import { useQuery } from '@/lib/query'
import { useSession } from '@/lib/session'

const router = useRouter()
const { user, logout } = useSession()
const { theme, setTheme } = useTheme()
const profile = useQuery(customers.me)
provide(profileKey, profile)

const nav = [
  { to: '/', label: 'Головна', icon: House },
  { to: '/accounts', label: 'Рахунки', icon: Wallet },
  { to: '/transfers', label: 'Перекази', icon: ArrowLeftRight },
  { to: '/cards', label: 'Картки', icon: CreditCard },
  { to: '/statement', label: 'Виписка', icon: ReceiptText },
]
const isActive = (to: string) => {
  const path = router.currentRoute.value.path
  return to === '/' ? path === '/' : path.startsWith(to)
}
const name = computed(() =>
  profile.data.value
    ? `${profile.data.value.firstName} ${profile.data.value.lastName}`
    : (user.value?.email ?? ''),
)
const menu = computed<MenuItem[]>(() => [
  { type: 'label', label: name.value },
  { label: 'Профіль', icon: UserRound, onSelect: () => void router.push('/profile') },
  { type: 'separator' },
  { type: 'label', label: 'Тема' },
  {
    type: 'radio',
    value: theme.value,
    onUpdate: (v) => setTheme(v as 'light' | 'dark' | 'system'),
    options: [
      { value: 'system', label: 'Як у системі' },
      { value: 'light', label: 'Світла' },
      { value: 'dark', label: 'Темна' },
    ],
  },
  { type: 'separator' },
  {
    label: 'Вийти',
    icon: LogOut,
    onSelect: async () => {
      await logout()
      await router.replace('/login')
    },
  },
])
</script>

<template>
  <div class="min-h-dvh pb-20 lg:pb-0">
    <header class="sticky top-0 z-[100] border-b border-line bg-surface">
      <div
        class="mx-auto flex h-16 max-w-page items-center justify-between gap-6 px-4 md:px-6 lg:px-8"
      >
        <AppLogo />
        <nav aria-label="Розділи" class="hidden gap-1 lg:flex">
          <RouterLink
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            :aria-current="isActive(item.to) ? 'page' : undefined"
            class="flex h-10 items-center rounded-full px-4 text-label text-fg-muted no-underline hover:text-fg aria-[current=page]:bg-primary-subtle aria-[current=page]:font-semibold aria-[current=page]:text-primary-text"
          >
            {{ item.label }}
          </RouterLink>
        </nav>
        <KDropdownMenu :items="menu">
          <template #trigger>
            <button
              type="button"
              class="cursor-pointer rounded-full border-0 bg-transparent p-1"
              :aria-label="`Меню: ${name}`"
            >
              <KAvatar :name="name" decorative />
            </button>
          </template>
        </KDropdownMenu>
      </div>
    </header>

    <main class="mx-auto max-w-page px-4 py-6 md:px-6 lg:px-8 lg:py-10">
      <RouterView />
    </main>

    <nav
      aria-label="Розділи"
      class="fixed inset-x-0 bottom-0 z-[100] flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <RouterLink
        v-for="item in nav"
        :key="item.to"
        :to="item.to"
        :aria-current="isActive(item.to) ? 'page' : undefined"
        class="flex h-16 grow basis-0 flex-col items-center justify-center gap-1 text-caption text-fg-muted no-underline aria-[current=page]:font-semibold aria-[current=page]:text-primary-text"
      >
        <KIcon :icon="item.icon" />
        {{ item.label }}
      </RouterLink>
    </nav>
  </div>
</template>
