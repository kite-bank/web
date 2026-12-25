<script setup lang="ts">
import {
  formatDate,
  KAlert,
  KButton,
  KCard,
  KCopyButton,
  KEmptyState,
  KLink,
  useConfirm,
  useToast,
} from '@kite-post/ui'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { accounts, statements } from '@/api'
import { errorText } from '@/api/http'
import OperationList from '@/components/OperationList.vue'
import PageTitle from '@/components/PageTitle.vue'
import QueryState from '@/components/QueryState.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { formatIban, shortIban } from '@/lib/iban'
import { accountLabel } from '@/lib/labels'
import { CURRENCY_NAME, formatMoney, money, toMinor } from '@/lib/money'
import { useQuery } from '@/lib/query'

const props = defineProps<{ id: string }>()
const router = useRouter()
const confirm = useConfirm()
const toast = useToast()
const {
  data: account,
  error,
  loading,
  reload,
} = useQuery(() => accounts.get(props.id), [() => props.id])
const operations = useQuery(
  () => statements.get({ accountId: props.id, size: 10 }),
  [() => props.id],
)

const held = computed(() => {
  if (!account.value) return null
  const { balance, availableBalance, currency } = account.value
  const minor = toMinor(balance.amount) - toMinor(availableBalance.amount)
  return minor ? money(minor, currency) : null
})

async function close() {
  const ok = await confirm({
    title: `Закрити рахунок ${shortIban(account.value!.iban)}?`,
    description:
      'Його картки теж закриються. Відкрити цей рахунок знову не можна, виписка залишиться.',
    confirmLabel: 'Закрити рахунок',
    cancelLabel: 'Залишити',
    tone: 'danger',
  })
  if (!ok) return
  try {
    await accounts.close(props.id)
    toast.success('Рахунок закрито')
    await reload()
  } catch (e) {
    toast.danger('Не вдалося закрити рахунок', { description: errorText(e) })
  }
}
</script>

<template>
  <QueryState :ready="!!account" :error="error" :loading="loading" @retry="reload">
    <div v-if="account">
      <PageTitle
        :title="`Рахунок ${shortIban(account.iban)}`"
        :description="CURRENCY_NAME[account.currency]"
      >
        <template v-if="account.status === 'OPEN'" #actions>
          <KButton variant="ghost" @click="close">Закрити рахунок</KButton>
          <KButton variant="primary" @click="router.push(`/transfers/new?from=${account.id}`)">
            Переказати
          </KButton>
        </template>
      </PageTitle>
      <KAlert v-if="account.status === 'FROZEN'" tone="info" class="mb-6">
        Рахунок заморожено, зверніться в підтримку. Гроші на нього надходять, але списати їх не
        можна.
      </KAlert>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <KCard>
          <dl class="m-0 grid gap-5 p-6">
            <div>
              <dt class="text-body-sm text-fg-muted">Баланс</dt>
              <dd class="kite-num m-0 font-display text-h2">{{ formatMoney(account.balance) }}</dd>
            </div>
            <div v-if="held" class="kite-num grid grid-cols-2 gap-4">
              <div>
                <dt class="text-body-sm text-fg-muted">Доступно</dt>
                <dd class="m-0 font-semibold">{{ formatMoney(account.availableBalance) }}</dd>
              </div>
              <div>
                <dt class="text-body-sm text-fg-muted">Очікує списання</dt>
                <dd class="m-0">{{ formatMoney(held) }}</dd>
              </div>
            </div>
            <div>
              <dt class="text-body-sm text-fg-muted">IBAN</dt>
              <dd class="m-0 flex items-start gap-2">
                <span class="font-mono text-mono">{{ formatIban(account.iban) }}</span>
                <KCopyButton :value="account.iban" label="Копіювати IBAN" toast />
              </dd>
            </div>
            <div class="flex items-center justify-between gap-4">
              <div>
                <dt class="text-body-sm text-fg-muted">Відкрито</dt>
                <dd class="m-0">{{ formatDate(account.openedAt) }}</dd>
              </div>
              <dd class="m-0"><StatusBadge :label="accountLabel[account.status]" /></dd>
            </div>
          </dl>
        </KCard>
        <section aria-labelledby="ops">
          <div class="mb-3 flex items-center justify-between gap-4">
            <h2 id="ops" class="m-0 font-display text-h3">Операції</h2>
            <KLink :to="`/statement?account=${account.id}`" variant="standalone" size="sm"
              >Уся виписка</KLink
            >
          </div>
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
              />
              <KEmptyState
                v-else
                size="sm"
                title="Операцій ще немає"
                description="Поповніть рахунок переказом за IBAN."
              />
            </QueryState>
          </KCard>
        </section>
      </div>
    </div>
  </QueryState>
</template>
