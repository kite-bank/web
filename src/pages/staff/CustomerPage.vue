<script setup lang="ts">
import {
  formatDate,
  formatPhone,
  KAppShellPageHeader,
  KButton,
  KCard,
  KDescriptionItem,
  KDescriptionList,
  KEmptyState,
  KPagination,
  KSelect,
  KTab,
  KTabs,
  KTabsList,
  KTabsPanel,
  useToast,
} from '@kite-post/ui'
import { computed, ref, watch } from 'vue'

import { accounts, cards, customers, ledger, statements } from '@/api'
import type { Account, StatementLine } from '@/api/types'
import AuditTable from '@/components/AuditTable.vue'
import CurrencyMark from '@/components/CurrencyMark.vue'
import OperationList from '@/components/OperationList.vue'
import QueryState from '@/components/QueryState.vue'
import ReasonDialog, { type ReasonRequest } from '@/components/ReasonDialog.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { formatIban, shortIban } from '@/lib/iban'
import { accessLabel, accountLabel, cardLabel, kycLabel } from '@/lib/labels'
import { CURRENCY_NAME, formatMoney } from '@/lib/money'
import { useQuery } from '@/lib/query'

const props = defineProps<{ id: string }>()
const SIZE = 25
const toast = useToast()
const customer = useQuery(() => customers.get(props.id), [() => props.id])
const list = useQuery(() => accounts.list(props.id), [() => props.id])
const cardList = useQuery(() => cards.list(props.id), [() => props.id])
const name = computed(() =>
  customer.data.value
    ? `${customer.data.value.firstName} ${customer.data.value.lastName}`
    : 'Клієнт',
)

const accountId = ref<string | null>(null)
const page = ref(1)
watch(accountId, () => (page.value = 1), { flush: 'sync' })
watch(list.data, (all) => (accountId.value ??= all?.[0]?.id ?? null))
const operations = useQuery(
  async () =>
    accountId.value
      ? statements.get({ accountId: accountId.value, page: page.value - 1, size: SIZE })
      : null,
  [accountId, page],
)

const request = ref<ReasonRequest | null>(null)
const auditTable = ref<InstanceType<typeof AuditTable>>()
function done() {
  toast.success('Готово. Дію записано в журнал')
  void list.reload()
  void cardList.reload()
  void operations.reload()
  void auditTable.value?.reload()
}
/** Відповідь на дію вже містить клієнта: окремий GET записав би в audit зайвий перегляд. */
const update =
  (action: (reason: string) => ReturnType<typeof customers.get>) => async (reason: string) => {
    customer.data.value = await action(reason)
  }

const decideKyc = (status: 'VERIFIED' | 'REJECTED') =>
  (request.value = {
    title: status === 'VERIFIED' ? 'Підтвердити KYC?' : 'Відмовити в KYC?',
    description: 'Рішення остаточне: змінити його потім не можна.',
    confirmLabel: status === 'VERIFIED' ? 'Підтвердити KYC' : 'Відмовити в KYC',
    danger: status === 'REJECTED',
    action: update((reason) => customers.decideKyc(props.id, status, reason)),
  })
const setBlocked = (blocked: boolean) =>
  (request.value = {
    title: blocked ? 'Заблокувати клієнта?' : 'Розблокувати клієнта?',
    description: blocked
      ? 'Клієнт не зможе увійти, а всі його рахунки заморозяться.'
      : 'Клієнт знову зможе увійти. Рахунки залишаться замороженими: розморозьте потрібні окремо.',
    confirmLabel: blocked ? 'Заблокувати клієнта' : 'Розблокувати клієнта',
    danger: blocked,
    action: update((reason) => customers.setBlocked(props.id, blocked, reason)),
  })
const setFrozen = (a: Account, frozen: boolean) =>
  (request.value = {
    title: `${frozen ? 'Заморозити' : 'Розморозити'} рахунок ${shortIban(a.iban)}?`,
    description: frozen
      ? 'Списання зупиняться, зокрема з карток. Надходження проходитимуть.'
      : 'Клієнт знову зможе витрачати гроші з рахунку.',
    confirmLabel: frozen ? 'Заморозити рахунок' : 'Розморозити рахунок',
    danger: frozen,
    action: (reason) => (frozen ? accounts.freeze(a.id, reason) : accounts.unfreeze(a.id, reason)),
  })
const close = (a: Account) =>
  (request.value = {
    title: `Закрити рахунок ${shortIban(a.iban)}?`,
    description:
      'Можливо лише з нульовим балансом і без незавершених оплат. Відкрити знову не можна.',
    confirmLabel: 'Закрити рахунок',
    danger: true,
    action: (reason) => accounts.close(a.id, reason),
  })
const reverse = (line: StatementLine) =>
  (request.value = {
    title: 'Сторнувати операцію?',
    description: `${line.title}, ${formatMoney(line.amount, true)}. З’явиться дзеркальна операція для всіх сторін; зробити це можна лише раз.`,
    confirmLabel: 'Сторнувати операцію',
    danger: true,
    action: (reason) => ledger.reverse(line.operationId, reason),
  })
</script>

<template>
  <div>
    <KAppShellPageHeader
      :title="name"
      :breadcrumbs="[{ label: 'Клієнти', to: '/staff/customers' }, { label: name }]"
    >
      <template v-if="customer.data.value" #actions>
        <KButton v-if="customer.data.value.accessStatus === 'ACTIVE'" @click="setBlocked(true)"
          >Заблокувати</KButton
        >
        <KButton v-else @click="setBlocked(false)">Розблокувати</KButton>
        <template v-if="customer.data.value.kycStatus === 'PENDING'">
          <KButton @click="decideKyc('REJECTED')">Відмовити в KYC</KButton>
          <KButton variant="primary" @click="decideKyc('VERIFIED')">Підтвердити KYC</KButton>
        </template>
      </template>
    </KAppShellPageHeader>
    <QueryState
      :ready="!!customer.data.value"
      :error="customer.error.value"
      :loading="customer.loading.value"
      @retry="customer.reload"
    >
      <div v-if="customer.data.value" class="grid gap-6">
        <KCard>
          <KDescriptionList class="p-6" :columns="3">
            <KDescriptionItem label="KYC"
              ><StatusBadge :label="kycLabel[customer.data.value.kycStatus]"
            /></KDescriptionItem>
            <KDescriptionItem label="Доступ"
              ><StatusBadge :label="accessLabel[customer.data.value.accessStatus]"
            /></KDescriptionItem>
            <KDescriptionItem label="Email" :value="customer.data.value.email" />
            <KDescriptionItem label="Телефон" :value="formatPhone(customer.data.value.phone)" />
            <KDescriptionItem
              label="Дата народження"
              :value="formatDate(customer.data.value.birthDate)"
            />
            <KDescriptionItem
              label="Зареєстровано"
              :value="formatDate(customer.data.value.registeredAt)"
            />
          </KDescriptionList>
        </KCard>
        <KTabs default-value="accounts" label="Дані клієнта">
          <KTabsList>
            <KTab value="accounts" :count="list.data.value?.length ?? 0">Рахунки</KTab>
            <KTab value="operations">Операції</KTab>
            <KTab value="cards" :count="cardList.data.value?.length ?? 0">Картки</KTab>
            <KTab value="audit">Журнал</KTab>
          </KTabsList>
          <KTabsPanel value="accounts" class="pt-4">
            <KCard>
              <QueryState
                :ready="!!list.data.value"
                :error="list.error.value"
                :loading="list.loading.value"
                @retry="list.reload"
              >
                <KEmptyState
                  v-if="!list.data.value?.length"
                  size="sm"
                  title="Рахунків немає"
                  description="Їх відкриває сам клієнт після верифікації."
                />
                <ul v-else class="m-0 list-none divide-y divide-line p-0">
                  <li
                    v-for="a in list.data.value"
                    :key="a.id"
                    class="flex flex-wrap items-center gap-x-6 gap-y-3 px-6 py-4"
                  >
                    <CurrencyMark :currency="a.currency" />
                    <div class="min-w-64 grow">
                      <p class="m-0 flex items-center gap-2 font-medium">
                        {{ CURRENCY_NAME[a.currency] }}
                        <StatusBadge :label="accountLabel[a.status]" />
                      </p>
                      <p class="m-0 font-mono text-mono text-fg-muted">{{ formatIban(a.iban) }}</p>
                      <p v-if="a.freezeReason" class="m-0 text-body-sm">
                        Причина заморозки: {{ a.freezeReason }}
                      </p>
                    </div>
                    <div class="kite-num text-right">
                      <p class="m-0 font-semibold">{{ formatMoney(a.balance) }}</p>
                      <p class="m-0 text-caption text-fg-muted">
                        доступно {{ formatMoney(a.availableBalance) }}
                      </p>
                    </div>
                    <div v-if="a.status !== 'CLOSED'" class="flex gap-2">
                      <KButton size="sm" @click="setFrozen(a, a.status === 'OPEN')">{{
                        a.status === 'OPEN' ? 'Заморозити' : 'Розморозити'
                      }}</KButton>
                      <KButton size="sm" variant="ghost" @click="close(a)">Закрити</KButton>
                    </div>
                  </li>
                </ul>
              </QueryState>
            </KCard>
          </KTabsPanel>
          <KTabsPanel value="operations" class="pt-4">
            <KEmptyState
              v-if="!accountId"
              size="sm"
              title="Операцій немає"
              description="У клієнта ще немає рахунків."
            />
            <div v-else class="grid gap-4">
              <KSelect
                v-model="accountId"
                class="max-w-[24rem]"
                aria-label="Рахунок"
                :options="
                  (list.data.value ?? []).map((a) => ({
                    value: a.id,
                    label: `${CURRENCY_NAME[a.currency]} ${shortIban(a.iban)}`,
                  }))
                "
              />
              <KCard>
                <QueryState
                  :ready="!!operations.data.value"
                  :error="operations.error.value"
                  :loading="operations.loading.value"
                  @retry="operations.reload"
                >
                  <OperationList
                    v-if="operations.data.value?.items.length"
                    :lines="operations.data.value.items"
                  >
                    <template #actions="{ line }">
                      <span class="w-28 text-right">
                        <KButton
                          v-if="!line.reversed && line.type !== 'REVERSAL'"
                          size="sm"
                          variant="ghost"
                          @click="reverse(line)"
                          >Сторно</KButton
                        >
                      </span>
                    </template>
                  </OperationList>
                  <KEmptyState
                    v-else
                    size="sm"
                    title="Операцій немає"
                    description="Рахунком ще не користувалися."
                  />
                </QueryState>
              </KCard>
              <KPagination
                v-if="(operations.data.value?.total ?? 0) > SIZE"
                v-model:page="page"
                :page-size="SIZE"
                :page-sizes="false"
                :total="operations.data.value!.total"
              />
            </div>
          </KTabsPanel>
          <KTabsPanel value="cards" class="pt-4">
            <KCard>
              <QueryState
                :ready="!!cardList.data.value"
                :error="cardList.error.value"
                :loading="cardList.loading.value"
                @retry="cardList.reload"
              >
                <KEmptyState
                  v-if="!cardList.data.value?.length"
                  size="sm"
                  title="Карток немає"
                  description="Картками керує лише сам клієнт."
                />
                <ul v-else class="m-0 list-none divide-y divide-line p-0">
                  <li
                    v-for="c in cardList.data.value"
                    :key="c.id"
                    class="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                  >
                    <span class="font-mono text-mono">{{ c.maskedPan }}</span>
                    <span class="kite-num text-fg-muted">до {{ c.expires }}</span>
                    <StatusBadge :label="cardLabel[c.status]" />
                  </li>
                </ul>
              </QueryState>
            </KCard>
          </KTabsPanel>
          <KTabsPanel value="audit" class="pt-4">
            <KCard><AuditTable ref="auditTable" :customer-id="id" /></KCard>
          </KTabsPanel>
        </KTabs>
      </div>
    </QueryState>
    <ReasonDialog v-model="request" @done="done" />
  </div>
</template>
