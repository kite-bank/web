<script setup lang="ts">
import {
  KAppShell,
  KDropdownMenu,
  KButton,
  KSidebar,
  useTheme,
  type MenuItem,
  type SidebarGroup,
} from '@kite-post/ui'
import { LogOut, ScrollText, Settings, UserCog, Users } from '@lucide/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import AppLogo from '@/components/AppLogo.vue'
import { roleLabel } from '@/lib/labels'
import { useSession } from '@/lib/session'

const router = useRouter()
const { user, isAdmin, logout } = useSession()
const { theme, setTheme } = useTheme()

const nav = computed<SidebarGroup[]>(() => [
  { items: [{ label: 'Клієнти', icon: Users, to: '/staff/customers' }] },
  ...(isAdmin.value
    ? [
        {
          label: 'Адміністрування',
          items: [
            { label: 'Журнал дій', icon: ScrollText, to: '/staff/audit' },
            { label: 'Співробітники', icon: UserCog, to: '/staff/users' },
            { label: 'Тарифи й ліміти', icon: Settings, to: '/staff/settings' },
          ],
        },
      ]
    : []),
])
const menu = computed<MenuItem[]>(() => [
  {
    type: 'radio',
    value: theme.value,
    onUpdate: (v) => setTheme(v as 'light' | 'dark' | 'system'),
    options: [
      { value: 'system', label: 'Тема як у системі' },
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
  <KAppShell app-name="Kite Bank">
    <template #sidebar="{ inSheet }">
      <KSidebar :items="nav" :in-sheet="inSheet" label="Розділи">
        <template #header="{ collapsed }"><AppLogo to="/staff" :compact="collapsed" /></template>
      </KSidebar>
    </template>
    <template #header-start>
      <span class="text-label">{{ user ? roleLabel[user.role] : '' }}</span>
    </template>
    <template #header-end>
      <KDropdownMenu :items="menu">
        <template #trigger
          ><KButton variant="ghost">{{ user?.email }}</KButton></template
        >
      </KDropdownMenu>
    </template>
    <RouterView />
  </KAppShell>
</template>
