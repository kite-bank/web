import { describe, expect, it } from 'vitest'

import { formatIban, isValidIban, makeIban } from './iban'
import { formatMoney, fromMinor, parseAmount, toMinor } from './money'

describe('гроші', () => {
  it('переводить рядок у копійки й назад без похибок', () => {
    for (const s of ['0.00', '1.15', '-12.50', '9999999999999.99'])
      expect(fromMinor(toMinor(s))).toBe(s)
    expect(toMinor('-0.05')).toBe(-5)
  })
  it('розуміє ввід людини й відхиляє третій знак після коми', () => {
    expect(parseAmount('1 250,5')).toBe('1250.50')
    expect(parseAmount('7')).toBe('7.00')
    for (const bad of ['10,005', '', '-5', 'сто', '1.2.3']) expect(parseAmount(bad)).toBeNull()
  })
  it('форматує зі знаком і валютою', () => {
    expect(formatMoney({ amount: '-1250.00', currency: 'UAH' }).replace(/\s/g, ' ')).toBe(
      '−1 250,00 ₴',
    )
  })
})

describe('IBAN', () => {
  it('перевіряє mod-97', () => {
    // Приклад з реєстру SWIFT.
    expect(isValidIban('UA213223130000026007233566001')).toBe(true)
    expect(isValidIban('UA213223130000026007233566002')).toBe(false)
    expect(isValidIban('PL61109010140000071219812874')).toBe(false)
  })
  it('створює валідний номер', () => {
    expect(isValidIban(makeIban('377700', '42'))).toBe(true)
    expect(formatIban('UA213223')).toBe('UA21 3223')
  })
})
