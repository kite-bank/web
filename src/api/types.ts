// Контракт API (ProblemDetail — у http.ts). Джерело правил — docs/bank/stories.
// Суми — рядком (ADR-002), час — ISO 8601 UTC, сторінки — з нуля.

export type Currency = 'UAH' | 'USD' | 'EUR'
export interface Money {
  amount: string
  currency: Currency
}
export interface Page<T> {
  items: T[]
  page: number
  size: number
  total: number
}

// ——— auth ———
export type Role = 'CLIENT' | 'OPERATOR' | 'ADMIN'
export interface SessionUser {
  userId: string
  role: Role
  email: string
  /** Лише в CLIENT. */
  customerId: string | null
}
/** Refresh-токен сюди не входить: він приходить у HttpOnly-cookie. */
export interface Session {
  accessToken: string
  expiresInSeconds: number
  user: SessionUser
}
export interface StaffUser {
  id: string
  email: string
  role: 'OPERATOR' | 'ADMIN'
  status: 'ACTIVE' | 'BLOCKED'
  createdAt: string
}

// ——— customers ———
export type KycStatus = 'PENDING' | 'VERIFIED' | 'REJECTED'
export type AccessStatus = 'ACTIVE' | 'BLOCKED'
export interface Customer {
  id: string
  email: string
  firstName: string
  lastName: string
  phone: string
  birthDate: string
  kycStatus: KycStatus
  accessStatus: AccessStatus
  registeredAt: string
}
export interface Registration {
  email: string
  password: string
  firstName: string
  lastName: string
  phone: string
  birthDate: string
}

// ——— accounts ———
export type AccountStatus = 'OPEN' | 'FROZEN' | 'CLOSED'
export interface Account {
  id: string
  customerId: string
  iban: string
  currency: Currency
  status: AccountStatus
  balance: Money
  /** Баланс мінус активні hold. */
  availableBalance: Money
  openedAt: string
  /** Причина заморозки — лише для співробітника (ACC-2). */
  freezeReason?: string | null
}

// ——— transfers ———
export type TransferKind = 'OWN' | 'KITE' | 'EXTERNAL'
export type TransferStatus = 'CREATED' | 'COMPLETED' | 'REJECTED'
export interface TransferRequest {
  fromAccountId: string
  toIban: string
  amount: Money
  purpose?: string
  /** Обов'язкове, якщо валюти рахунків різні. */
  quoteId?: string
}
export interface TransferPreview {
  kind: TransferKind
  amount: Money
  fee: Money
  total: Money
  /** Валюта рахунку отримувача; відрізняється від amount.currency — потрібне котирування. */
  toCurrency: Currency
}
export interface Transfer {
  id: string
  kind: TransferKind
  status: TransferStatus
  fromAccountId: string
  fromIban: string
  toIban: string
  amount: Money
  fee: Money
  /** Скільки зараховано; відрізняється від amount лише у валютному переказі. */
  received: Money
  rate: string | null
  purpose: string
  rejectionReason: string | null
  operationId: string | null
  createdAt: string
}
export interface LimitUsage {
  dailyLimit: Money
  used: Money
  available: Money
}
export interface Tariff {
  dailyLimit: Money
  /** Частка: 0.0050 = 0,5 %. */
  feeRate: string
  /** У валюті рахунку-джерела. */
  feeMinimum: string
  updatedAt: string
}

// ——— fx ———
export interface Rate {
  from: Currency
  to: Currency
  rate: string
  fetchedAt: string
}
export interface Quote {
  id: string
  from: Currency
  to: Currency
  rate: string
  sell: Money
  buy: Money
  /** Котирування живе 30 секунд. */
  expiresAt: string
}
export interface FxSettings {
  /** Частка: 0.0100 = 1 %. */
  spread: string
}

// ——— cards ———
export type CardStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED'
export interface Card {
  id: string
  accountId: string
  maskedPan: string
  expires: string
  status: CardStatus
  issuedAt: string
}
/** Повний PAN приходить один раз — у відповіді на випуск. */
export interface IssuedCard {
  card: Card
  pan: string
}

// ——— statements ———
export type OperationType = 'TRANSFER' | 'CARD_CAPTURE' | 'REVERSAL' | 'INCOMING'
export type Category = 'OWN' | 'KITE' | 'EXTERNAL' | 'CARD' | 'INCOMING' | 'REVERSAL'
/** Рядок виписки — операція очима одного рахунку. */
export interface StatementLine {
  operationId: string
  accountId: string
  type: OperationType
  category: Category
  postedAt: string
  title: string
  purpose: string
  /** Зі знаком, разом із комісією. */
  amount: Money
  fee: Money
  balanceAfter: Money
  /** Операцію вже сторновано. */
  reversed: boolean
}
export interface StatementQuery {
  accountId: string
  from?: string
  to?: string
  query?: string
  direction?: 'IN' | 'OUT'
  page?: number
  size?: number
}
export interface Statement extends Page<StatementLine> {
  opening: Money
  closing: Money
  income: Money
  expense: Money
}
export interface Analytics {
  currency: Currency
  months: { month: string; income: string; expense: string }[]
  /** Витрати за категоріями, від більшої. */
  expenses: { category: Category; amount: string }[]
}

// ——— audit ———
export interface AuditEntry {
  id: string
  at: string
  actor: string
  actorRole: Role | 'SYSTEM'
  action: string
  customerId: string | null
  target: string
  reason: string | null
}
