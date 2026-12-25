import type { Category, Customer } from '@/api/types'
import { makeIban } from '@/lib/iban'
import { money } from '@/lib/money'

import { DEMO_PASSWORD, KITE_BANK_CODE, MockBank, type State } from './bank'

const uuid = (kind: '8' | '9' | 'a', n: number) =>
  `00000000-0000-4000-${kind}000-${String(n).padStart(12, '0')}`

/** Демо-дані: ті самі клієнти (й id), що їх створює бекенд із профілем dev-auth. */
export function seed(now = Date.now()): State {
  const ago = (days: number, hour = 12) => {
    const d = new Date(now - days * 86_400_000)
    if (days > 0) d.setHours(hour, (days * 7) % 60, 0, 0)
    return d.toISOString()
  }
  const customer = (
    n: number,
    email: string,
    firstName: string,
    lastName: string,
    phone: string,
    birthDate: string,
    kycStatus: Customer['kycStatus'],
    days: number,
  ): Customer => ({
    id: uuid('8', n),
    email,
    firstName,
    lastName,
    phone,
    birthDate,
    kycStatus,
    accessStatus: 'ACTIVE',
    registeredAt: ago(days),
  })
  const customers = [
    customer(
      1,
      'olena@example.com',
      'Олена',
      'Коваль',
      '+380671112233',
      '1994-03-12',
      'VERIFIED',
      190,
    ),
    customer(
      2,
      'taras@example.com',
      'Тарас',
      'Мельник',
      '+380502223344',
      '1988-10-02',
      'VERIFIED',
      160,
    ),
    customer(
      3,
      'iryna@example.com',
      'Ірина',
      'Бондар',
      '+380933334455',
      '2001-06-25',
      'PENDING',
      1,
    ),
  ]
  const user = (
    n: number,
    email: string,
    role: 'CLIENT' | 'OPERATOR' | 'ADMIN',
    customerId: string | null,
  ) => ({
    id: uuid('9', n),
    email,
    password: DEMO_PASSWORD,
    role,
    customerId,
    blocked: false,
    createdAt: ago(190),
  })
  const account = (
    n: number,
    owner: number,
    currency: 'UAH' | 'USD' | 'EUR',
    status: 'OPEN' | 'FROZEN' | 'CLOSED',
    days: number,
  ) => ({
    id: uuid('a', n),
    customerId: uuid('8', owner),
    iban: makeIban(KITE_BANK_CODE, String(26_200_000_104_000 + n * 1373)),
    currency,
    status,
    openedAt: ago(days),
    freezeReason: status === 'FROZEN' ? 'Перевірка підозрілого надходження' : null,
  })
  const card = (n: number, acc: number, last4: string, status: 'ACTIVE' | 'FROZEN') => ({
    id: uuid('a', 100 + n),
    accountId: uuid('a', acc),
    maskedPan: `**** **** **** ${last4}`,
    expires: '08/30',
    status,
    issuedAt: ago(120),
  })

  const state: State = {
    users: [
      user(1, 'olena@example.com', 'CLIENT', uuid('8', 1)),
      user(2, 'taras@example.com', 'CLIENT', uuid('8', 2)),
      user(3, 'iryna@example.com', 'CLIENT', uuid('8', 3)),
      user(4, 'operator@kite.example', 'OPERATOR', null),
      user(5, 'admin@kite.example', 'ADMIN', null),
    ],
    customers,
    accounts: [
      account(1, 1, 'UAH', 'OPEN', 188),
      account(2, 1, 'UAH', 'OPEN', 150),
      account(3, 1, 'USD', 'OPEN', 140),
      account(4, 1, 'EUR', 'CLOSED', 130),
      account(5, 2, 'UAH', 'OPEN', 158),
      account(6, 2, 'EUR', 'FROZEN', 100),
    ],
    operations: [],
    transfers: [],
    holds: [{ account: uuid('a', 1), minor: 64_900, merchant: 'Книгарня «Є»' }],
    cards: [card(1, 1, '4821', 'ACTIVE'), card(2, 3, '1907', 'FROZEN')],
    quotes: [],
    usedQuotes: [],
    audit: [],
    rates: [
      { from: 'USD', to: 'UAH', rate: '41.500000', fetchedAt: ago(0) },
      { from: 'EUR', to: 'UAH', rate: '48.200000', fetchedAt: ago(0) },
    ],
    tariff: {
      dailyLimit: { amount: '50000.00', currency: 'UAH' },
      feeRate: '0.0050',
      feeMinimum: '5.00',
      updatedAt: ago(190),
    },
    fx: { spread: '0.0100' },
    failures: {},
    sessionUserId: null,
    ibanSeq: 100,
  }

  const bank = new MockBank(state, () => now)
  const [uah, savings, usd] = [uuid('a', 1), uuid('a', 2), uuid('a', 3)]
  const op = (
    days: number,
    category: Category,
    title: string,
    from: string,
    to: string,
    minor: number,
    {
      currency = 'UAH' as const,
      purpose = '',
      counterTitle = '',
      fee = 0,
    }: {
      currency?: 'UAH' | 'USD' | 'EUR'
      purpose?: string
      counterTitle?: string
      fee?: number
    } = {},
  ) =>
    bank.post({
      type:
        category === 'CARD' ? 'CARD_CAPTURE' : category === 'INCOMING' ? 'INCOMING' : 'TRANSFER',
      category,
      title,
      counterTitle,
      purpose,
      at: ago(days, 9 + (days % 11)),
      postings: [
        { account: from, minor: -minor, currency },
        { account: to, minor, currency },
        ...(fee
          ? [
              { account: from, minor: -fee, currency },
              { account: `FEES-${currency}`, minor: fee, currency },
            ]
          : []),
      ],
    })

  const shops = ['Сільпо', 'Аптека «Доброго дня»', 'Нова пошта', 'Київстар', 'WOG', 'Rozetka']
  for (let m = 5; m >= 0; m--) {
    const base = m * 30 + 3
    op(base + 20, 'INCOMING', 'ТОВ «Північ»', 'EXTERNAL-UAH', uah, 4_850_000 + m * 35_000, {
      purpose: 'Заробітна плата',
    })
    op(base + 18, 'EXTERNAL', 'В інший банк ••\u00a06001', uah, 'EXTERNAL-UAH', 1_400_000, {
      purpose: 'Оренда квартири',
      fee: 7_000,
    })
    op(base + 16, 'OWN', 'На свій рахунок', uah, savings, 600_000, {
      counterTitle: 'Зі свого рахунку',
      purpose: 'Відкладаю',
    })
    shops.forEach((shop, i) =>
      op(
        base + 14 - i * 2,
        'CARD',
        shop,
        uah,
        'EXTERNAL-UAH',
        38_000 + ((m * 7 + i * 13) % 17) * 14_350,
      ),
    )
    op(base + 1, 'KITE', 'Клієнту Kite', uah, uuid('a', 5), 85_000 + m * 9_000, {
      counterTitle: 'Олена Коваль',
      purpose: 'За каву й квитки',
    })
  }
  op(90, 'INCOMING', 'Поповнення', 'EXTERNAL-USD', usd, 180_000, { currency: 'USD' })
  op(34, 'CARD', 'Spotify', usd, 'EXTERNAL-USD', 1_199, { currency: 'USD' })
  op(80, 'INCOMING', 'Поповнення', 'EXTERNAL-EUR', uuid('a', 6), 92_000, { currency: 'EUR' })
  state.operations.sort((a, b) => a.at.localeCompare(b.at))

  // Перекази клієнтки мають бути і в історії переказів, а не лише у виписці.
  const ibanOf = (id: string) => state.accounts.find((a) => a.id === id)?.iban
  state.transfers = state.operations
    .filter((o) => o.type === 'TRANSFER')
    .map((o) => {
      const [debit, credit, fee] = o.postings
      const amount = money(credit!.minor, 'UAH')
      return {
        id: o.id,
        kind: o.category as 'OWN' | 'KITE' | 'EXTERNAL',
        status: 'COMPLETED' as const,
        fromAccountId: debit!.account,
        fromIban: ibanOf(debit!.account)!,
        toIban: ibanOf(credit!.account) ?? 'UA213223130000026007233566001',
        amount,
        fee: money(fee ? -fee.minor : 0, 'UAH'),
        received: amount,
        rate: null,
        purpose: o.purpose,
        rejectionReason: null,
        operationId: o.id,
        createdAt: o.at,
        customerId: uuid('8', 1),
        key: o.id,
        hash: '',
        uahMinor: credit!.minor,
      }
    })
  return state
}
