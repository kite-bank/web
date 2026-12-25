<script setup lang="ts">
import {
  KAlert,
  KButton,
  KCopyButton,
  KDialog,
  KDialogBody,
  KDialogFooter,
  KEmptyState,
  KField,
  KSelect,
  useConfirm,
  useToast,
} from '@kite-post/ui'
import { CreditCard } from '@lucide/vue'
import { computed, ref } from 'vue'

import { accounts, cards } from '@/api'
import { errorText } from '@/api/http'
import type { Card, IssuedCard } from '@/api/types'
import CardFace from '@/components/CardFace.vue'
import PageTitle from '@/components/PageTitle.vue'
import QueryState from '@/components/QueryState.vue'
import { shortIban } from '@/lib/iban'
import { CURRENCY_NAME, formatMoney } from '@/lib/money'
import { useAction, useQuery } from '@/lib/query'

const confirm = useConfirm()
const toast = useToast()
const { data, error, loading, reload } = useQuery(async () => {
  const [list, own] = await Promise.all([cards.list(), accounts.list()])
  return { cards: list, accounts: own }
})
const visible = computed(() =>
  (data.value?.cards ?? [])
    .filter((c) => c.status !== 'CLOSED')
    .map((card) => ({ card, account: data.value!.accounts.find((a) => a.id === card.accountId) })),
)
const open = computed(() => (data.value?.accounts ?? []).filter((a) => a.status === 'OPEN'))

const issuing = ref(false)
const accountId = ref<string | null>(null)
/** Повний PAN тримаємо лише поки відкрите вікно: показати його вдруге банк не може. */
const issued = ref<IssuedCard | null>(null)
const issue = useAction()

function startIssue() {
  accountId.value = open.value[0]?.id ?? null
  issue.error.value = null
  issuing.value = true
}
async function submitIssue() {
  await issue.run(async () => {
    const card = await cards.issue(accountId.value!)
    issuing.value = false
    issued.value = card
    await reload()
  })
}

const busy = ref<string | null>(null)
async function act(card: Card, action: () => Promise<unknown>, done: string) {
  busy.value = card.id
  try {
    await action()
    toast.success(done)
    await reload()
  } catch (e) {
    toast.danger('Не вдалося змінити картку', { description: errorText(e) })
  } finally {
    busy.value = null
  }
}
async function close(card: Card) {
  const ok = await confirm({
    title: `Закрити картку ${card.maskedPan.slice(-4)}?`,
    description: 'Платити нею більше не вийде. Гроші залишаться на рахунку.',
    confirmLabel: 'Закрити картку',
    cancelLabel: 'Залишити',
    tone: 'danger',
  })
  if (ok) await act(card, () => cards.close(card.id), 'Картку закрито')
}
const groupPan = (pan: string) => pan.replace(/(.{4})(?=.)/g, '$1 ')
</script>

<template>
  <div>
    <PageTitle title="Картки" description="Віртуальні дебетові картки до ваших рахунків.">
      <template v-if="open.length" #actions>
        <KButton variant="primary" @click="startIssue">Випустити картку</KButton>
      </template>
    </PageTitle>
    <QueryState :ready="!!data" :error="error" :loading="loading" @retry="reload">
      <ul v-if="visible.length" class="m-0 grid list-none gap-8 p-0 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="{ card, account } in visible" :key="card.id" class="grid content-start gap-3">
          <CardFace :pan="card.maskedPan" :expires="card.expires" :status="card.status" />
          <p v-if="account" class="kite-num m-0">
            {{ CURRENCY_NAME[account.currency] }} {{ shortIban(account.iban) }}
            <span class="block text-body-sm text-fg-muted">
              Доступно {{ formatMoney(account.availableBalance) }}
            </span>
          </p>
          <div class="flex flex-wrap gap-2">
            <KButton
              v-if="card.status === 'ACTIVE'"
              size="sm"
              :disabled="busy === card.id"
              @click="act(card, () => cards.freeze(card.id), 'Картку заморожено')"
              >Заморозити</KButton
            >
            <KButton
              v-else
              size="sm"
              :disabled="busy === card.id"
              @click="act(card, () => cards.unfreeze(card.id), 'Картку розморожено')"
              >Розморозити</KButton
            >
            <KButton size="sm" variant="ghost" :disabled="busy === card.id" @click="close(card)">
              Закрити
            </KButton>
          </div>
        </li>
      </ul>
      <KEmptyState
        v-else
        :icon="CreditCard"
        title="Карток ще немає"
        :description="
          open.length
            ? 'Випустіть віртуальну картку й платіть в інтернеті.'
            : 'Картку можна випустити до відкритого рахунку.'
        "
      />
    </QueryState>

    <KDialog
      v-model:open="issuing"
      title="Випустити картку"
      description="Картка буде готова одразу."
    >
      <form @submit.prevent="submitIssue">
        <KDialogBody>
          <div class="grid gap-4">
            <KAlert v-if="issue.error.value" tone="danger" live="assertive">{{
              issue.error.value
            }}</KAlert>
            <KField label="Рахунок картки">
              <KSelect
                v-model="accountId"
                :options="
                  open.map((a) => ({
                    value: a.id,
                    label: `${CURRENCY_NAME[a.currency]} ${shortIban(a.iban)}`,
                  }))
                "
              />
            </KField>
          </div>
        </KDialogBody>
        <KDialogFooter>
          <KButton @click="issuing = false">Скасувати</KButton>
          <KButton type="submit" variant="primary" :loading="issue.pending.value"
            >Випустити картку</KButton
          >
        </KDialogFooter>
      </form>
    </KDialog>

    <KDialog
      :open="!!issued"
      title="Картку випущено"
      description="Збережіть номер зараз: повністю ми показуємо його лише один раз."
      :close-on-outside-click="false"
      @update:open="(v: boolean) => !v && (issued = null)"
    >
      <KDialogBody>
        <div v-if="issued" class="grid justify-items-center gap-4">
          <CardFace :pan="groupPan(issued.pan)" :expires="issued.card.expires" status="ACTIVE" />
          <KCopyButton :value="issued.pan" label="Копіювати номер" with-label size="md" />
        </div>
      </KDialogBody>
      <KDialogFooter>
        <KButton variant="primary" @click="issued = null">Номер збережено</KButton>
      </KDialogFooter>
    </KDialog>
  </div>
</template>
