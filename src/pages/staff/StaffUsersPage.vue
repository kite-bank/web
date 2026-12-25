<script setup lang="ts">
import {
  formatDate,
  KAlert,
  KAppShellPageHeader,
  KButton,
  KCard,
  KDialog,
  KDialogBody,
  KDialogFooter,
  KField,
  KInput,
  KRadioGroup,
  KTable,
  KTableBody,
  KTableCell,
  KTableHead,
  KTableHeader,
  KTableRow,
  useToast,
} from '@kite-post/ui'
import { reactive, ref } from 'vue'

import { auth } from '@/api'
import { ApiError, errorText } from '@/api/http'
import type { StaffUser } from '@/api/types'
import QueryState from '@/components/QueryState.vue'
import ReasonDialog, { type ReasonRequest } from '@/components/ReasonDialog.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { accessLabel, roleLabel } from '@/lib/labels'
import { useQuery } from '@/lib/query'
import { useSession } from '@/lib/session'

const { user } = useSession()
const toast = useToast()
const { data, error, loading, reload } = useQuery(auth.staff)
const request = ref<ReasonRequest | null>(null)

const creating = ref(false)
const form = reactive({ email: '', password: '' })
const role = ref<string | null>('OPERATOR')
const errors = ref<Record<string, string>>({})
const formError = ref<string | null>(null)
const pending = ref(false)

function start() {
  Object.assign(form, { email: '', password: '' })
  role.value = 'OPERATOR'
  errors.value = {}
  formError.value = null
  creating.value = true
}
async function create() {
  if (pending.value) return
  pending.value = true
  formError.value = null
  errors.value = {}
  try {
    await auth.createStaff({ ...form, role: role.value as StaffUser['role'] })
    creating.value = false
    form.password = ''
    toast.success('Співробітника додано')
    await reload()
  } catch (e) {
    formError.value = errorText(e)
    if (e instanceof ApiError) errors.value = e.fields
  } finally {
    pending.value = false
  }
}
const setBlocked = (u: StaffUser, blocked: boolean) =>
  (request.value = {
    title: `${blocked ? 'Заблокувати' : 'Розблокувати'} ${u.email}?`,
    confirmLabel: blocked ? 'Заблокувати вхід' : 'Розблокувати вхід',
    danger: blocked,
    action: (reason) => auth.setStaffBlocked(u.id, blocked, reason),
  })
</script>

<template>
  <div>
    <KAppShellPageHeader title="Співробітники" description="Оператори й адміністратори банку.">
      <template #actions
        ><KButton variant="primary" @click="start">Додати співробітника</KButton></template
      >
    </KAppShellPageHeader>
    <KCard>
      <QueryState :ready="!!data" :error="error" :loading="loading" @retry="reload">
        <KTable aria-label="Співробітники">
          <KTableHeader
            ><KTableRow
              ><KTableHead>Email</KTableHead><KTableHead>Роль</KTableHead
              ><KTableHead>Доступ</KTableHead><KTableHead>Додано</KTableHead
              ><KTableHead><span class="sr-only">Дії</span></KTableHead></KTableRow
            ></KTableHeader
          >
          <KTableBody>
            <KTableRow v-for="u in data ?? []" :key="u.id">
              <KTableCell>{{ u.email }}</KTableCell>
              <KTableCell>{{ roleLabel[u.role] }}</KTableCell>
              <KTableCell><StatusBadge :label="accessLabel[u.status]" /></KTableCell>
              <KTableCell class="kite-num">{{ formatDate(u.createdAt, 'short') }}</KTableCell>
              <KTableCell class="text-right">
                <!-- Себе заблокувати не можна, щоб банк не лишився без адміна. -->
                <span v-if="u.id === user?.userId" class="text-fg-muted">Це ви</span>
                <KButton v-else size="sm" @click="setBlocked(u, u.status === 'ACTIVE')">{{
                  u.status === 'ACTIVE' ? 'Заблокувати' : 'Розблокувати'
                }}</KButton>
              </KTableCell>
            </KTableRow>
          </KTableBody>
        </KTable>
      </QueryState>
    </KCard>
    <KDialog
      v-model:open="creating"
      title="Додати співробітника"
      description="Передайте тимчасовий пароль особисто, не листом."
    >
      <form novalidate @submit.prevent="create">
        <KDialogBody>
          <div class="grid gap-4">
            <KAlert v-if="formError" tone="danger" live="assertive">{{ formError }}</KAlert>
            <KField label="Email" :error="errors.email ?? null"
              ><KInput v-model="form.email" type="email" autocomplete="off"
            /></KField>
            <KField
              label="Тимчасовий пароль"
              hint="Щонайменше 10 символів"
              :error="errors.password ?? null"
              ><KInput v-model="form.password" type="password" autocomplete="new-password"
            /></KField>
            <KRadioGroup
              v-model="role"
              label="Роль"
              :options="[
                {
                  value: 'OPERATOR',
                  label: 'Оператор',
                  description: 'Клієнти, KYC, заморозка, сторно',
                },
                {
                  value: 'ADMIN',
                  label: 'Адміністратор',
                  description: 'Усе, що оператор, і ще тарифи та співробітники',
                },
              ]"
            />
          </div>
        </KDialogBody>
        <KDialogFooter>
          <KButton @click="creating = false">Скасувати</KButton>
          <KButton type="submit" variant="primary" :loading="pending">Додати співробітника</KButton>
        </KDialogFooter>
      </form>
    </KDialog>
    <ReasonDialog v-model="request" @done="reload" />
  </div>
</template>
