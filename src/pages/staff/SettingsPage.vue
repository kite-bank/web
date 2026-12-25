<script setup lang="ts">
import { KAppShellPageHeader, KButton, KCard, KField, KInput, useToast } from '@kite-post/ui'
import { computed, reactive, ref, watch } from 'vue'

import { fx, ledger, transfers } from '@/api'
import type { Currency } from '@/api/types'
import AmountInput from '@/components/AmountInput.vue'
import QueryState from '@/components/QueryState.vue'
import ReasonDialog, { type ReasonRequest } from '@/components/ReasonDialog.vue'
import { isValidIban, normalizeIban } from '@/lib/iban'
import { formatMoney, formatShare, parseAmount, toMinor } from '@/lib/money'
import { useAction, useQuery } from '@/lib/query'

const toast = useToast()
const tariff = useQuery(transfers.tariff)
const spread = useQuery(fx.settings)
const request = ref<ReasonRequest | null>(null)

const comma = (s: string) => s.replace('.', ',')
/** «0,5» % → «0.0050»: зсув на два знаки рядком, без дробових чисел. Понад 100 % — null. */
function percentToShare(text: string): string | null {
  const percent = parseAmount(text)
  if (!percent || toMinor(percent) > 10_000) return null
  const digits = String(toMinor(percent)).padStart(5, '0')
  return `${digits.slice(0, -4)}.${digits.slice(-4)}`
}
const shareToPercent = (share: string) => comma(String(Math.round(Number(share) * 10_000) / 100))

const form = reactive({ limit: '', rate: '', minimum: '' })
const spreadText = ref('')
watch(tariff.data, (t) => {
  if (t)
    Object.assign(form, {
      limit: comma(t.dailyLimit.amount),
      rate: shareToPercent(t.feeRate),
      minimum: comma(t.feeMinimum),
    })
})
watch(spread.data, (s) => {
  if (s) spreadText.value = shareToPercent(s.spread)
})
const parsed = computed(() => ({
  limit: parseAmount(form.limit),
  rate: percentToShare(form.rate),
  minimum: parseAmount(form.minimum),
}))
const parsedSpread = computed(() => percentToShare(spreadText.value))
const PERCENT = 'Вкажіть відсоток від 0 до 100, до двох знаків після коми'
const AMOUNT = 'Вкажіть суму, до двох знаків після коми'

function saveTariff() {
  const { limit, rate, minimum } = parsed.value
  if (!limit || !rate || !minimum) return
  request.value = {
    title: 'Змінити тариф переказів?',
    description: `Ліміт ${formatMoney({ amount: limit, currency: 'UAH' })} на добу, комісія ${formatShare(rate)}. Діятиме одразу для всіх клієнтів.`,
    confirmLabel: 'Змінити тариф',
    action: async (reason) => {
      tariff.data.value = await transfers.setTariff({
        dailyLimit: { amount: limit, currency: 'UAH' },
        feeRate: rate,
        feeMinimum: minimum,
        reason,
      })
    },
  }
}
function saveSpread() {
  const value = parsedSpread.value
  if (!value) return
  request.value = {
    title: 'Змінити спред?',
    description: `Новий спред ${formatShare(value)} діятиме в наступних котируваннях.`,
    confirmLabel: 'Змінити спред',
    action: async (reason) => {
      spread.data.value = await fx.setSettings({ spread: value, reason })
    },
  }
}

const demo = reactive({ iban: '', amount: '', currency: 'UAH' as Currency })
const { pending, error, run } = useAction()
async function topUp() {
  const amount = parseAmount(demo.amount)
  if (!amount || !isValidIban(normalizeIban(demo.iban))) {
    error.value = 'Перевірте IBAN і суму'
    return
  }
  if (
    await run(() => ledger.incoming(normalizeIban(demo.iban), { amount, currency: demo.currency }))
  ) {
    toast.success('Рахунок поповнено')
    demo.amount = ''
  }
}
const currencies: Currency[] = ['UAH', 'USD', 'EUR']
</script>

<template>
  <div>
    <KAppShellPageHeader
      title="Тарифи й ліміти"
      description="Кожна зміна — з причиною й записом у журналі."
    />
    <div class="grid max-w-form gap-6">
      <KCard>
        <QueryState
          :ready="!!tariff.data.value"
          :error="tariff.error.value"
          :loading="tariff.loading.value"
          @retry="tariff.reload"
        >
          <form class="grid gap-4 p-6" novalidate @submit.prevent="saveTariff">
            <h2 class="m-0 font-display text-h3">Перекази</h2>
            <KField
              label="Добовий ліміт клієнта"
              hint="На перекази іншим людям, у гривневому еквіваленті"
              :error="parsed.limit ? null : AMOUNT"
              ><AmountInput v-model="form.limit" currency="UAH"
            /></KField>
            <div class="grid items-start gap-4 md:grid-cols-2">
              <KField label="Комісія в інші банки" :error="parsed.rate ? null : PERCENT"
                ><KInput v-model="form.rate" suffix="%" inputmode="decimal"
              /></KField>
              <KField
                label="Мінімальна комісія"
                hint="У валюті рахунку"
                :error="parsed.minimum ? null : AMOUNT"
                ><KInput v-model="form.minimum" inputmode="decimal"
              /></KField>
            </div>
            <KButton type="submit" class="w-fit">Змінити тариф</KButton>
          </form>
        </QueryState>
      </KCard>
      <KCard>
        <QueryState
          :ready="!!spread.data.value"
          :error="spread.error.value"
          :loading="spread.loading.value"
          :lines="2"
          @retry="spread.reload"
        >
          <form class="grid gap-4 p-6" novalidate @submit.prevent="saveSpread">
            <h2 class="m-0 font-display text-h3">Валютні перекази</h2>
            <KField label="Спред до ринкового курсу" :error="parsedSpread ? null : PERCENT"
              ><KInput v-model="spreadText" suffix="%" inputmode="decimal"
            /></KField>
            <KButton type="submit" class="w-fit">Змінити спред</KButton>
          </form>
        </QueryState>
      </KCard>
      <KCard variant="subtle">
        <form class="grid gap-4 p-6" novalidate @submit.prevent="topUp">
          <div>
            <h2 class="m-0 font-display text-h3">Тестове поповнення</h2>
            <p class="m-0 text-fg-muted">
              Імітує вхідний платіж з іншого банку. Лише для демо й тестів.
            </p>
          </div>
          <KField label="IBAN клієнта" :error="error"
            ><KInput v-model="demo.iban" autocomplete="off"
          /></KField>
          <KField label="Сума"
            ><AmountInput v-model="demo.amount" :currency="demo.currency"
          /></KField>
          <fieldset class="m-0 flex gap-4 border-0 p-0">
            <legend class="mb-1 p-0 text-label">Валюта рахунку</legend>
            <label v-for="c in currencies" :key="c" class="flex min-h-10 items-center gap-2"
              ><input v-model="demo.currency" type="radio" name="currency" :value="c" />
              {{ c }}</label
            >
          </fieldset>
          <KButton type="submit" class="w-fit" :loading="pending">Поповнити рахунок</KButton>
        </form>
      </KCard>
    </div>
    <ReasonDialog v-model="request" @done="toast.success('Зміни збережено')" />
  </div>
</template>
