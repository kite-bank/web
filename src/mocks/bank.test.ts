import { beforeEach, describe, expect, it } from 'vitest'

import type { TransferRequest } from '@/api/types'
import { makeIban } from '@/lib/iban'
import { toMinor } from '@/lib/money'

import { DEMO_PASSWORD, MockBank, mulHalfEven, Problem, type Actor } from './bank'
import { seed } from './seed'

const OTHER_BANK = makeIban('305299', '42')
const id = (kind: string, n: number) => `00000000-0000-4000-${kind}000-00000000000${n}`
const olena: Actor = { role: 'CLIENT', userId: id('9', 1), customerId: id('8', 1) }
const taras: Actor = { role: 'CLIENT', userId: id('9', 2), customerId: id('8', 2) }
const operator: Actor = { role: 'OPERATOR', userId: id('9', 4), customerId: null }

let now: number
let bank: MockBank
beforeEach(() => {
  now = Date.parse('2026-12-25T10:00:00Z')
  bank = new MockBank(seed(now), () => now)
})

function status(action: () => unknown): number {
  try {
    action()
  } catch (e) {
    if (e instanceof Problem) return e.status
    throw e
  }
  return 200
}
const request = (amount: string, toIban: string, extra: Partial<TransferRequest> = {}) => ({
  fromAccountId: id('a', 1),
  toIban,
  amount: { amount, currency: 'UAH' as const },
  ...extra,
})
const iban = (n: number) => bank.s.accounts.find((a) => a.id === id('a', n))!.iban
const balance = (n: number, who = olena) => toMinor(bank.getAccount(who, id('a', n)).balance.amount)
const allPostings = () => bank.s.operations.flatMap((o) => o.postings)

describe('перекази за stories', () => {
  it('TR-3, TR-8: комісія 0.5 % HALF_EVEN, мінімум 5.00', () => {
    const fee = (amount: string) => bank.preview(olena, request(amount, OTHER_BANK)).fee.amount
    expect([fee('4000.00'), fee('2001.00'), fee('2003.00'), fee('300.00')]).toEqual([
      '20.00',
      '10.00',
      '10.02',
      '5.00',
    ])
    expect(mulHalfEven(12_5, '0.1')).toBe(12)
  })

  it('TR-6: повтор ключа не рухає грошей, інші дані з тим самим ключем — 422', () => {
    const before = balance(1)
    const first = bank.transfer(olena, request('100.00', iban(5)), 'k-1')
    expect(bank.transfer(olena, request('100.00', iban(5)), 'k-1')).toEqual(first)
    expect(balance(1)).toBe(before - 10_000)
    expect(status(() => bank.transfer(olena, request('200.00', iban(5)), 'k-1'))).toBe(422)
    expect(status(() => bank.transfer(olena, request('100.00', iban(5)), null))).toBe(400)
  })

  it('TR-7: ліміт рівно до межі, свої рахунки поза ним, нова доба — заново', () => {
    bank.transfer(olena, request('1000.00', iban(2)), 'own')
    expect(bank.limit(olena).used.amount).toBe('0.00')
    bank.transfer(olena, request('45000.00', iban(5)), 'a')
    expect(status(() => bank.transfer(olena, request('5000.01', iban(5)), 'b'))).toBe(422)
    bank.transfer(olena, request('5000.00', iban(5)), 'c')
    expect(bank.limit(olena).available.amount).toBe('0.00')
    now += 86_400_000
    expect(bank.limit(olena).available.amount).toBe('50000.00')
  })

  it('TR-4, TR-5: відмова зберігається без проводок', () => {
    const operations = bank.s.operations.length
    bank.setFrozen(operator, id('a', 1), true, 'перевірка')
    expect(status(() => bank.transfer(olena, request('1.00', iban(5)), 'k'))).toBe(422)
    expect(bank.s.operations).toHaveLength(operations)
    expect(bank.listTransfers(olena).items[0]?.status).toBe('REJECTED')
  })

  it('валютний переказ — лише за дійсним котируванням, один раз', () => {
    const sell = { amount: '4150.00', currency: 'UAH' as const }
    expect(status(() => bank.transfer(olena, request('4150.00', iban(3)), 'x'))).toBe(422)
    const old = bank.quote(olena, sell, 'USD')
    now += 31_000
    const with_ = (quoteId: string) => request('4150.00', iban(3), { quoteId })
    expect(status(() => bank.transfer(olena, with_(old.id), 'y'))).toBe(422)
    const quote = bank.quote(olena, sell, 'USD')
    expect(bank.transfer(olena, with_(quote.id), 'z').received).toEqual(quote.buy)
    expect(status(() => bank.transfer(olena, with_(quote.id), 'w'))).toBe(422)
  })
})

describe('інваріанти', () => {
  it('сума всіх проводок у кожній валюті — 0, зокрема після сторно', () => {
    const t = bank.transfer(olena, request('700.00', OTHER_BANK), 'k')
    const before = balance(1)
    bank.reverse(operator, t.operationId!, 'помилка банку')
    expect(balance(1)).toBe(before + 70_500)
    expect(status(() => bank.reverse(operator, t.operationId!, 'ще раз'))).toBe(409)
    for (const c of ['UAH', 'USD', 'EUR'])
      expect(
        allPostings()
          .filter((p) => p.currency === c)
          .reduce((n, p) => n + p.minor, 0),
      ).toBe(0)
  })
  it('баланс у виписці збігається з балансом рахунку', () => {
    const s = bank.statement(olena, { accountId: id('a', 1) })
    expect(toMinor(s.closing.amount)).toBe(balance(1))
    expect(s.items[0]?.balanceAfter).toEqual(s.closing)
  })
})

describe('доступ', () => {
  it('чужий рахунок — 404; причину заморозки клієнт не бачить', () => {
    expect(status(() => bank.getAccount(olena, id('a', 5)))).toBe(404)
    expect(bank.getAccount(taras, id('a', 6))).not.toHaveProperty('freezeReason')
    expect(bank.getAccount(operator, id('a', 6)).freezeReason).toBeTruthy()
  })
  it('CA-2: після 5 невдач вхід закрито на 15 хв навіть із правильним паролем', () => {
    const login = (p: string) => status(() => bank.login('olena@example.com', p))
    for (let i = 0; i < 5; i++) expect(login('ні')).toBe(401)
    expect(login(DEMO_PASSWORD)).toBe(429)
    now += 15 * 60_000 + 1
    expect(login(DEMO_PASSWORD)).toBe(200)
  })
  it('CA-5, CA-6: блокування заморожує рахунки, розблокування їх не розморожує', () => {
    bank.setCustomerBlocked(operator, id('8', 1), true, 'підозра')
    expect(bank.listAccounts(operator, id('8', 1)).map((a) => a.status)).toEqual([
      'FROZEN',
      'FROZEN',
      'FROZEN',
      'CLOSED',
    ])
    const unfreeze = () => bank.setFrozen(operator, id('a', 1), false, 'ок')
    expect(status(unfreeze)).toBe(409)
    bank.setCustomerBlocked(operator, id('8', 1), false, 'перевірено')
    expect(bank.getAccount(olena, id('a', 1)).status).toBe('FROZEN')
    expect(status(unfreeze)).toBe(200)
  })
})
