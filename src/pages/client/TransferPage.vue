<script setup lang="ts">
import {
  KAlert,
  KButton,
  KCard,
  KEmptyState,
  KField,
  KInput,
  KSelect,
  KToggleGroup,
  KToggleGroupItem,
} from '@kite-post/ui'
import { CircleCheck } from '@lucide/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { accounts, fx, transfers } from '@/api'
import { ApiError, errorText } from '@/api/http'
import type { Account, Quote, Transfer, TransferPreview, TransferRequest } from '@/api/types'
import AmountInput from '@/components/AmountInput.vue'
import PageTitle from '@/components/PageTitle.vue'
import QueryState from '@/components/QueryState.vue'
import { formatIban, isValidIban, normalizeIban, shortIban } from '@/lib/iban'
import { categoryLabel } from '@/lib/labels'
import { CURRENCY_NAME, describeRate, formatMoney, parseAmount, toMinor } from '@/lib/money'
import { useAction, useQuery } from '@/lib/query'

const route = useRoute()
const router = useRouter()
const { data, error: loadError, loading, reload } = useQuery(() => accounts.list())

const step = ref<'form' | 'confirm' | 'done'>('form')
const mode = ref<string>('iban')
const fromId = ref<string | null>(null)
const ownToId = ref<string | null>(null)
const iban = ref('')
const amount = ref('')
const purpose = ref('')
const submitted = ref(false)

const sources = computed(() => (data.value ?? []).filter((a) => a.status === 'OPEN'))
const from = computed(() => sources.value.find((a) => a.id === fromId.value))
// Заморожений рахунок гроші приймає, тож як отримувач він доступний.
const targets = computed(() =>
  (data.value ?? []).filter((a) => a.status !== 'CLOSED' && a.id !== fromId.value),
)
const target = computed(() => targets.value.find((a) => a.id === ownToId.value))
const option = (a: Account) => ({
  value: a.id,
  label: `${CURRENCY_NAME[a.currency]} ${shortIban(a.iban)}`,
  description: formatMoney(a.availableBalance),
})

watch(sources, (list) => {
  const wanted = list.find((a) => a.id === route.query.from)
  fromId.value ??= (wanted ?? list[0])?.id ?? null
})
watch(fromId, (id) => {
  if (ownToId.value === id) ownToId.value = null
})

const parsed = computed(() => parseAmount(amount.value))
const toIban = computed(() =>
  mode.value === 'own' ? (target.value?.iban ?? '') : normalizeIban(iban.value),
)
const errors = computed(() => ({
  to: mode.value === 'own' && !target.value ? 'Оберіть рахунок отримувача' : null,
  iban:
    mode.value === 'iban' && !isValidIban(toIban.value)
      ? 'Перевірте IBAN: UA і 27 цифр, без помилок'
      : mode.value === 'iban' && toIban.value === from.value?.iban
        ? 'Це той самий рахунок. Вкажіть інший IBAN'
        : null,
  amount:
    !parsed.value || !toMinor(parsed.value)
      ? 'Вкажіть суму більшу за 0, до двох знаків після коми'
      : null,
}))

const request = computed<TransferRequest | null>(() =>
  from.value && parsed.value
    ? {
        fromAccountId: from.value.id,
        toIban: toIban.value,
        amount: { amount: parsed.value, currency: from.value.currency },
        ...(purpose.value.trim() ? { purpose: purpose.value.trim() } : {}),
      }
    : null,
)

// ——— підтвердження ———
const preview = ref<TransferPreview | null>(null)
const quote = ref<Quote | null>(null)
const secondsLeft = ref(0)
const result = ref<Transfer | null>(null)
const { pending, error, run } = useAction()
/**
 * Один ключ на одне підтвердження: повторне натискання чи обрив зв'язку не переказують удруге (TR-6).
 * Новий ключ — лише коли змінився сам запит.
 */
let idempotencyKey = ''
/** Відповіді не було: переказ міг пройти. Дозволяємо лише повтор із тим самим ключем. */
const uncertain = ref(false)
let ticker: ReturnType<typeof setInterval> | undefined
onBeforeUnmount(() => clearInterval(ticker))

async function loadQuote() {
  clearInterval(ticker)
  quote.value = await fx.quote(request.value!.amount, preview.value!.toCurrency)
  idempotencyKey = crypto.randomUUID()
  const tick = () =>
    (secondsLeft.value = Math.max(
      0,
      Math.ceil((Date.parse(quote.value!.expiresAt) - Date.now()) / 1000),
    ))
  tick()
  ticker = setInterval(tick, 500)
}

async function toConfirm() {
  submitted.value = true
  if (!request.value || Object.values(errors.value).some(Boolean)) return
  await run(async () => {
    quote.value = null
    preview.value = await transfers.preview(request.value!)
    idempotencyKey = crypto.randomUUID()
    if (preview.value.toCurrency !== preview.value.amount.currency) await loadQuote()
    step.value = 'confirm'
  })
}

async function send() {
  if (!request.value || pending.value) return
  pending.value = true
  error.value = null
  try {
    result.value = await transfers.create(
      { ...request.value, ...(quote.value ? { quoteId: quote.value.id } : {}) },
      idempotencyKey,
    )
    uncertain.value = false
    clearInterval(ticker)
    step.value = 'done'
  } catch (e) {
    error.value = errorText(e)
    // Відмову збережено під цим ключем: наступна спроба — це вже новий переказ. Після обриву
    // зв'язку чи 5xx результат невідомий, тож ключ лишається, навіть якщо курс уже застарів.
    uncertain.value = !(e instanceof ApiError) || e.status === 0 || e.status >= 500
    if (e instanceof ApiError && e.status === 422) idempotencyKey = crypto.randomUUID()
  } finally {
    pending.value = false
  }
}

function back() {
  clearInterval(ticker)
  error.value = null
  step.value = 'form'
}
function again() {
  amount.value = ''
  purpose.value = ''
  submitted.value = false
  result.value = null
  step.value = 'form'
  void reload()
}
</script>

<template>
  <div class="mx-auto max-w-form">
    <PageTitle
      v-if="step !== 'done'"
      :title="step === 'form' ? 'Новий переказ' : 'Перевірте переказ'"
    />
    <QueryState :ready="!!data" :error="loadError" :loading="loading" @retry="reload">
      <KEmptyState
        v-if="!sources.length && step === 'form'"
        title="Немає рахунку, з якого можна переказати"
        description="Потрібен відкритий рахунок. Заморожений рахунок лише приймає гроші."
      >
        <template #actions
          ><KButton @click="router.push('/accounts')">До рахунків</KButton></template
        >
      </KEmptyState>

      <KCard v-else-if="step === 'form'">
        <form class="grid gap-6 p-4 sm:p-6" novalidate @submit.prevent="toConfirm">
          <KAlert v-if="error" tone="danger" live="assertive">{{ error }}</KAlert>
          <KToggleGroup v-model="mode" required block label="Кому">
            <KToggleGroupItem value="iban">За IBAN</KToggleGroupItem>
            <KToggleGroupItem value="own">Між своїми</KToggleGroupItem>
          </KToggleGroup>
          <div class="grid gap-4">
            <KField label="З рахунку">
              <KSelect v-model="fromId" :options="sources.map(option)" />
            </KField>
            <KField v-if="mode === 'own'" label="На рахунок" :error="submitted ? errors.to : null">
              <KSelect
                v-model="ownToId"
                :options="targets.map(option)"
                placeholder="Свій рахунок"
              />
            </KField>
            <KField v-else label="IBAN отримувача" :error="submitted ? errors.iban : null">
              <KInput
                v-model="iban"
                autocomplete="off"
                spellcheck="false"
                placeholder="UA21 3223 1300 0002 6007 2335 6600 1"
              />
            </KField>
          </div>
          <KField
            label="Сума"
            :error="submitted ? errors.amount : null"
            :hint="from ? `Доступно ${formatMoney(from.availableBalance)}` : ''"
          >
            <AmountInput v-model="amount" :currency="from?.currency ?? 'UAH'" />
          </KField>
          <KField label="Призначення" optional>
            <KInput v-model="purpose" :maxlength="140" show-count />
          </KField>
          <KButton type="submit" variant="primary" size="lg" block :loading="pending">Далі</KButton>
        </form>
      </KCard>

      <KCard v-else-if="step === 'confirm' && preview && from">
        <div class="grid gap-6 p-4 sm:p-6">
          <KAlert v-if="error" tone="danger" live="assertive">{{ error }}</KAlert>
          <div>
            <p class="m-0 text-fg-muted">Спишемо з рахунку {{ shortIban(from.iban) }}</p>
            <p class="kite-num m-0 font-display text-h1">{{ formatMoney(preview.total) }}</p>
          </div>
          <dl class="kite-num m-0 grid gap-3">
            <div class="row">
              <dt>Сума переказу</dt>
              <dd>{{ formatMoney(preview.amount) }}</dd>
            </div>
            <div class="row">
              <dt>Комісія</dt>
              <dd>{{ toMinor(preview.fee.amount) ? formatMoney(preview.fee) : 'Без комісії' }}</dd>
            </div>
            <template v-if="quote">
              <div class="row">
                <dt>Курс</dt>
                <dd>{{ describeRate(quote.rate, quote.from, quote.to) }}</dd>
              </div>
              <div class="row">
                <dt>Буде зараховано</dt>
                <dd class="font-semibold">{{ formatMoney(quote.buy) }}</dd>
              </div>
            </template>
            <div class="row">
              <dt>Кому</dt>
              <dd>
                {{ categoryLabel[preview.kind] }}
                <span class="block font-mono text-mono">{{ formatIban(toIban) }}</span>
              </dd>
            </div>
            <div v-if="purpose.trim()" class="row">
              <dt>Призначення</dt>
              <dd>{{ purpose.trim() }}</dd>
            </div>
          </dl>
          <p v-if="quote && !uncertain" class="kite-num m-0 text-body-sm text-fg-muted">
            {{
              secondsLeft
                ? `Курс зафіксовано ще на ${secondsLeft} с`
                : 'Курс застарів. Оновіть його, щоб продовжити'
            }}
          </p>
          <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <KButton size="lg" :disabled="pending || uncertain" @click="back">Змінити</KButton>
            <KButton
              v-if="quote && !secondsLeft && !uncertain"
              variant="primary"
              size="lg"
              :loading="pending"
              @click="run(loadQuote)"
            >
              Оновити курс
            </KButton>
            <KButton v-else variant="primary" size="lg" :loading="pending" @click="send">
              {{ uncertain ? 'Повторити запит' : `Переказати ${formatMoney(preview.amount)}` }}
            </KButton>
          </div>
        </div>
      </KCard>

      <div
        v-else-if="result"
        class="grid justify-items-center gap-6 py-10 text-center"
        role="status"
      >
        <CircleCheck :size="56" class="text-success-text" aria-hidden="true" />
        <div class="grid gap-2">
          <h1 class="m-0 font-display text-h2">Гроші переказано</h1>
          <p class="kite-num m-0 text-fg-muted">
            {{ formatMoney(result.received) }}
            {{ result.kind === 'EXTERNAL' ? 'надіслано на рахунок' : 'уже на рахунку' }}
            {{ shortIban(result.toIban) }}
          </p>
        </div>
        <div class="flex flex-wrap justify-center gap-3">
          <KButton size="lg" @click="again">Ще один переказ</KButton>
          <KButton size="lg" variant="primary" @click="router.push('/')">На головну</KButton>
        </div>
      </div>
    </QueryState>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
.row dt {
  flex-shrink: 0;
  color: var(--kite-color-text-muted);
}
.row dd {
  margin: 0;
  text-align: right;
  overflow-wrap: anywhere;
}
</style>
