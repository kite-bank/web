import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

import { setExpiredHandler } from '@/api/http'
import type { Role } from '@/api/types'
import { restoreSession, useSession } from '@/lib/session'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    guest?: boolean
    roles?: Role[]
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    component: () => import('@/pages/auth/LoginPage.vue'),
    meta: { guest: true, title: 'Вхід' },
  },
  {
    path: '/register',
    component: () => import('@/pages/auth/RegisterPage.vue'),
    meta: { guest: true, title: 'Реєстрація' },
  },
  {
    path: '/',
    component: () => import('@/layouts/ClientLayout.vue'),
    meta: { roles: ['CLIENT'] },
    children: [
      {
        path: '',
        component: () => import('@/pages/client/HomePage.vue'),
        meta: { title: 'Головна' },
      },
      {
        path: 'accounts',
        component: () => import('@/pages/client/AccountsPage.vue'),
        meta: { title: 'Рахунки' },
      },
      {
        path: 'accounts/:id',
        component: () => import('@/pages/client/AccountPage.vue'),
        props: true,
        meta: { title: 'Рахунок' },
      },
      {
        path: 'transfers',
        component: () => import('@/pages/client/TransfersPage.vue'),
        meta: { title: 'Перекази' },
      },
      {
        path: 'transfers/new',
        component: () => import('@/pages/client/TransferPage.vue'),
        meta: { title: 'Новий переказ' },
      },
      {
        path: 'cards',
        component: () => import('@/pages/client/CardsPage.vue'),
        meta: { title: 'Картки' },
      },
      {
        path: 'statement',
        component: () => import('@/pages/client/StatementPage.vue'),
        meta: { title: 'Виписка' },
      },
      {
        path: 'profile',
        component: () => import('@/pages/client/ProfilePage.vue'),
        meta: { title: 'Профіль' },
      },
    ],
  },
  {
    path: '/staff',
    component: () => import('@/layouts/StaffLayout.vue'),
    meta: { roles: ['OPERATOR', 'ADMIN'] },
    children: [
      { path: '', redirect: '/staff/customers' },
      { path: 'customers', component: () => import('@/pages/staff/CustomersPage.vue') },
      {
        path: 'customers/:id',
        component: () => import('@/pages/staff/CustomerPage.vue'),
        props: true,
      },
      {
        path: 'audit',
        component: () => import('@/pages/staff/AuditPage.vue'),
        meta: { roles: ['ADMIN'] },
      },
      {
        path: 'users',
        component: () => import('@/pages/staff/StaffUsersPage.vue'),
        meta: { roles: ['ADMIN'] },
      },
      {
        path: 'settings',
        component: () => import('@/pages/staff/SettingsPage.vue'),
        meta: { roles: ['ADMIN'] },
      },
    ],
  },
  { path: '/:rest(.*)*', redirect: '/' },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
})

const { user, expire } = useSession()
export const homeFor = (role: Role) => (role === 'CLIENT' ? '/' : '/staff')

/** Повертаємо лише на свою сторінку: «//evil.com» у ?next= — це чужий сайт. */
export const safeNext = (next: unknown) =>
  typeof next === 'string' && /^\/(?![/\\])/.test(next) ? next : null

// Це зручність, а не захист: права перевіряє бекенд на кожному запиті.
router.beforeEach(async (to) => {
  await restoreSession()
  if (!user.value)
    return to.meta.guest || { path: '/login', query: to.path === '/' ? {} : { next: to.fullPath } }
  const home = homeFor(user.value.role)
  if (to.meta.guest) return home
  const role = user.value.role
  return to.matched.every((r) => !r.meta.roles || r.meta.roles.includes(role)) || home
})

router.afterEach((to) => {
  if (to.meta.title) document.title = `${to.meta.title} · Kite Bank`
})

setExpiredHandler(() => {
  expire()
  const next = router.currentRoute.value.fullPath
  void router.replace({ path: '/login', query: { next, expired: '1' } })
})
