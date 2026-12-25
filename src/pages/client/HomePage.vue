<script setup lang="ts">
import { KAlert, KButton, KCard, KEmptyState, KLink, KProgress } from '@kite-post/ui'
import { Plus, Send, Wallet } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import { accounts, fx, statements, transfers } from '@/api'
import AccountRow from '@/components/AccountRow.vue'
import OpenAccountDialog from '@/components/OpenAccountDialog.vue'
import OperationList from '@/components/OperationList.vue'
import QueryState from '@/components/QueryState.vue'
import { formatMoney, formatRate, money, toMinor } from '@/lib/money'
import { useProfile } from '@/lib/profile'
import { useQuery } from '@/lib/query'

const router = useRouter()
const profile = useProfile()
const list = useQuery(() => accounts.list())
const rates = useQuery(fx.rates)
const limit = useQuery(transfers.limit)
const opening = ref(false)

const live = computed(() => (list.data.value ?? []).filter((a) => a.status !== 'CLOSED'))
const main = computed(() => live.value.find((a) => a.currency === 'UAH') ?? live.value[0])
const recent = useQuery(
  async () =>
    main.value ? (await statements.get({ accountId: main.value.id, size: 6 })).items : [],
  [() => main.value?.id],
)

/** Орієнтовна сума в гривні; без курсу хоч для однієї валюти не показуємо нічого, а не менше. */
const total = computed(() => {
  let sum = 0
  for (const a of live.value) {
    const minor = toMinor(a.balance.amount)
    if (a.currency === 'UAH') sum += minor
    else {
      const rate = rates.data.value?.find((r) => r.from === a.currency && r.to === 'UAH')
      if (!rate) return null
      sum += Math.round(minor * Number(rate.rate))
    }
  }
  return money(sum, 'UAH')
})
const rateText = computed(() =>
  (rates.data.value ?? []).map((r) => `1 ${r.from} = ${formatRate(r.rate)} ${r.to}`).join(' · '),
)
const verified = computed(() => profile.data.value?.kycStatus === 'VERIFIED')
</script>

<template>
  <div class="grid gap-8">
    <KAlert
      v-if="profile.data.value?.kycStatus === 'PENDING'"
      tone="warning"
      title="Перевіряємо ваші дані"
    >
      Щойно оператор підтвердить верифікацію, ви зможете відкрити рахунок.
    </KAlert>
    <KAlert
      v-else-if="profile.data.value?.kycStatus === 'REJECTED'"
      tone="danger"
      title="У верифікації відмовлено"
    >
      Відкрити рахунок не вийде. Зверніться в підтримку, щоб дізнатися подробиці.
    </KAlert>

    <header class="flex flex-wrap items-end justify-between gap-6">
      <div class="grid gap-1">
        <h1 class="m-0 text-body font-normal text-fg-muted">Усього на рахунках</h1>
        <p class="kite-num m-0 min-h-12 font-display text-h1 sm:text-display">
          <template v-if="total && list.data.value">{{ formatMoney(total) }}</template>
          <template v-else-if="!list.loading.value && !rates.loading.value">—</template>
        </p>
        <p v-if="rates.data.value?.length" class="kite-num m-0 text-body-sm text-fg-muted">
          Орієнтовно за курсом: {{ rateText }}
        </p>
      </div>
      <KButton
        v-if="live.length"
        variant="primary"
        size="lg"
        @click="router.push('/transfers/new')"
      >
        <template #leading><Send :size="20" /></template>
        Переказати
      </KButton>
    </header>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      <div class="grid gap-6">
        <section aria-labelledby="accounts-title">
          <div class="mb-3 flex items-center justify-between gap-4">
            <h2 id="accounts-title" class="m-0 font-display text-h3">Рахунки</h2>
            <KButton v-if="live.length" size="sm" variant="ghost" @click="opening = true">
              <template #leading><Plus :size="16" /></template>
              Відкрити ще
            </KButton>
          </div>
          <KCard>
            <QueryState
              :ready="!!list.data.value"
              :error="list.error.value"
              :loading="list.loading.value"
              @retry="list.reload"
            >
              <ul v-if="live.length" class="m-0 list-none p-0 py-2">
                <AccountRow v-for="a in live" :key="a.id" :account="a" />
              </ul>
              <KEmptyState
                v-else
                :icon="Wallet"
                title="Тут з’являться ваші рахунки"
                :description="
                  verified
                    ? 'Відкрийте перший — у гривні, доларах або євро.'
                    : 'Рахунок можна відкрити після верифікації.'
                "
              >
                <template v-if="verified" #actions>
                  <KButton variant="primary" @click="opening = true">Відкрити рахунок</KButton>
                </template>
              </KEmptyState>
            </QueryState>
          </KCard>
        </section>

        <section v-if="live.length && limit.data.value" aria-label="Добовий ліміт">
          <KCard>
            <div class="grid gap-3 p-6">
              <KProgress
                label="Переказано іншим за сьогодні"
                show-value
                :value="toMinor(limit.data.value.used.amount)"
                :max="Math.max(1, toMinor(limit.data.value.dailyLimit.amount))"
                :format-value="() => formatMoney(limit.data.value!.used)"
              />
              <p class="kite-num m-0 text-body-sm text-fg-muted">
                Ще доступно {{ formatMoney(limit.data.value.available) }} з
                {{ formatMoney(limit.data.value.dailyLimit) }}. Перекази між своїми рахунками не
                рахуються.
              </p>
            </div>
          </KCard>
        </section>
      </div>

      <section v-if="main" aria-labelledby="recent-title">
        <div class="mb-3 flex h-8 items-center justify-between gap-4">
          <h2 id="recent-title" class="m-0 font-display text-h3">Останні операції</h2>
          <KLink :to="`/statement?account=${main.id}`" variant="standalone" size="sm">
            Уся виписка
          </KLink>
        </div>
        <KCard>
          <QueryState
            :ready="!!recent.data.value"
            :error="recent.error.value"
            :loading="recent.loading.value"
            @retry="recent.reload"
          >
            <OperationList v-if="recent.data.value?.length" :lines="recent.data.value" />
            <KEmptyState
              v-else
              size="sm"
              title="Операцій ще немає"
              description="Тут з’являться перекази, надходження й карткові оплати."
            />
          </QueryState>
        </KCard>
      </section>
    </div>
    <OpenAccountDialog v-model:open="opening" @opened="list.reload" />
  </div>
</template>
