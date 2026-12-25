<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Analytics } from '@/api/types'
import { formatMoney, SYMBOL, toMinor } from '@/lib/money'

/** Надходження й витрати за місяцями: пари стовпчиків від спільного нуля. */
const props = defineProps<{ data: Analytics }>()

const HEIGHT = 160
const active = ref<number | null>(null)

const top = computed(() => {
  const max = Math.max(
    1,
    ...props.data.months.flatMap((m) => [toMinor(m.income), toMinor(m.expense)]),
  )
  // Кругла верхня межа шкали: 1, 2, 2.5 або 5 на степінь десяти.
  const power = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 2.5, 5, 10].map((k) => k * power).find((v) => v >= max)!
})
const compact = new Intl.NumberFormat('uk-UA', { notation: 'compact', maximumFractionDigits: 1 })
const ticks = computed(() =>
  [1, 0.5, 0].map((k) => ({
    k,
    label: `${compact.format((top.value * k) / 100)}\u00a0${SYMBOL[props.data.currency]}`,
  })),
)
const name = (month: string) =>
  new Intl.DateTimeFormat('uk-UA', { month: 'long' }).format(new Date(`${month}-15T12:00:00`))
const bars = computed(() =>
  props.data.months.map((m) => ({
    ...m,
    incomeH: (toMinor(m.income) / top.value) * HEIGHT,
    expenseH: (toMinor(m.expense) / top.value) * HEIGHT,
  })),
)
const format = (amount: string) => formatMoney({ amount, currency: props.data.currency })
</script>

<template>
  <figure class="flow m-0 grid gap-4">
    <figcaption class="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-fg-muted">
      <span class="flex items-center gap-2"><i class="income size-3 rounded-xs" />Надходження</span>
      <span class="flex items-center gap-2"><i class="expense size-3 rounded-xs" />Витрати</span>
    </figcaption>
    <div class="flex gap-3" aria-hidden="true" @pointerleave="active = null">
      <div
        class="kite-num relative w-14 shrink-0 text-right text-caption text-fg-muted"
        :style="{ height: `${HEIGHT}px` }"
      >
        <span
          v-for="t in ticks"
          :key="t.k"
          class="absolute right-0 -translate-y-1/2 whitespace-nowrap"
          :style="{ top: `${(1 - t.k) * 100}%` }"
          >{{ t.label }}</span
        >
      </div>
      <div class="relative grow">
        <div
          v-for="t in ticks"
          :key="t.k"
          class="absolute inset-x-0 border-t border-line"
          :style="{ top: `${(1 - t.k) * HEIGHT}px` }"
        />
        <div class="relative flex">
          <div
            v-for="(b, i) in bars"
            :key="b.month"
            class="grow basis-0 rounded-sm"
            :class="active === i && 'bg-surface-hover/60'"
            @pointerenter="active = i"
            @pointerdown="active = i"
          >
            <div class="flex items-end justify-center gap-0.5" :style="{ height: `${HEIGHT}px` }">
              <span class="bar income" :style="{ height: `${b.incomeH}px` }" />
              <span class="bar expense" :style="{ height: `${b.expenseH}px` }" />
            </div>
            <span class="block pt-2 text-center text-caption text-fg-muted">
              {{ name(b.month).slice(0, 3) }}
            </span>
          </div>
        </div>
        <div
          v-if="active !== null && bars[active]"
          class="kite-num pointer-events-none absolute -top-2 z-10 grid gap-1 rounded-md border border-line bg-surface-raised p-3 text-body-sm whitespace-nowrap shadow-lg"
          :style="
            active < bars.length / 2
              ? { left: `${((active + 1) / bars.length) * 100}%` }
              : { right: `${((bars.length - active) / bars.length) * 100}%` }
          "
        >
          <strong class="first-letter:uppercase">{{ name(bars[active]!.month) }}</strong>
          <span>Надходження: {{ format(bars[active]!.income) }}</span>
          <span>Витрати: {{ format(bars[active]!.expense) }}</span>
        </div>
      </div>
    </div>
    <details class="text-body-sm">
      <summary class="w-fit cursor-pointer text-fg-link">Показати таблицею</summary>
      <table class="kite-num mt-3 w-full">
        <thead class="text-fg-muted">
          <tr>
            <th scope="col" class="py-1 text-left font-medium">Місяць</th>
            <th scope="col" class="py-1 text-right font-medium">Надходження</th>
            <th scope="col" class="py-1 text-right font-medium">Витрати</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in bars" :key="b.month" class="border-t border-line">
            <th scope="row" class="py-2 text-left font-normal">{{ name(b.month) }}</th>
            <td class="py-2 text-right">{{ format(b.income) }}</td>
            <td class="py-2 text-right">{{ format(b.expense) }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </figure>
</template>

<style scoped>
/* Пара перевірена на розрізнення при дальтонізмі й контраст ≥ 3:1 в обох темах. */
.income {
  background: var(--kite-sky-500);
}
.expense {
  background: var(--kite-amber-600);
}
.bar {
  width: min(1.25rem, 35%);
  border-radius: 4px 4px 0 0;
}
</style>
