import type { Currency, Money } from '@/api/types'

// Рахуємо в копійках цілими числами: 0.1 + 0.2 у дробових дає 0.30000000000000004 (ADR-002).

export const CURRENCIES: Currency[] = ['UAH', 'USD', 'EUR']
export const SYMBOL: Record<Currency, string> = { UAH: '₴', USD: '$', EUR: '€' }
export const CURRENCY_NAME: Record<Currency, string> = {
  UAH: 'Гривня',
  USD: 'Долар США',
  EUR: 'Євро',
}

/** «-12.50» → -1250. */
export function toMinor(amount: string): number {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(amount)
  if (!m) throw new Error(`Не сума: ${amount}`)
  const minor = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'))
  return m[1] && minor ? -minor : minor
}

export function fromMinor(minor: number): string {
  const abs = Math.abs(minor)
  return `${minor < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

export const money = (minor: number, currency: Currency): Money => ({
  amount: fromMinor(minor),
  currency,
})

const nf = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** «1 250,00 ₴». Копійки показуємо завжди: у банку «.00» — теж інформація. */
export function formatMoney(m: Money, sign = false): string {
  const minor = toMinor(m.amount)
  const prefix = minor < 0 ? '−' : sign && minor > 0 ? '+' : ''
  return `${prefix}${nf.format(Math.abs(minor) / 100)}\u00a0${SYMBOL[m.currency]}`
}

/** Ввід людини: «1 250,5» → «1250.50». Не сума або понад два знаки після коми → null. */
export function parseAmount(raw: string): string | null {
  const text = raw.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')
  if (!/^\d{1,13}(\.\d{0,2})?$/.test(text)) return null
  return fromMinor(toMinor(text.replace(/\.$/, '')))
}

/** Частка → відсотки: «0.0050» → «0,5 %». */
export const formatShare = (share: string) =>
  `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(Number(share) * 100)}\u00a0%`

export const formatRate = (rate: string) =>
  new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(
    Number(rate),
  )

/** Курс словами. Менший за одиницю перевертаємо: «1 USD = 41,92 UAH», а не «1 UAH = 0,0239 USD». */
export function describeRate(rate: string, from: string, to: string): string {
  const value = Number(rate)
  return value < 1
    ? `1 ${to} = ${formatRate(String(1 / value))} ${from}`
    : `1 ${from} = ${formatRate(rate)} ${to}`
}
