// Мок банку: ті самі правила, що в docs/bank/stories, але в пам'яті браузера.
// Це не зразок для бекенду: тут один потік, тож гонок, транзакцій і блокувань немає.
import type {
  Account,
  Analytics,
  AuditEntry,
  Card,
  Category,
  Currency,
  Customer,
  FxSettings,
  IssuedCard,
  LimitUsage,
  Money,
  OperationType,
  Page,
  Quote,
  Rate,
  Registration,
  Role,
  Session,
  StaffUser,
  Statement,
  StatementLine,
  StatementQuery,
  Tariff,
  Transfer,
  TransferPreview,
  TransferRequest,
} from '@/api/types'
import { isValidIban, makeIban, normalizeIban, shortIban } from '@/lib/iban'
import { CURRENCIES, fromMinor, money, toMinor } from '@/lib/money'

export const KITE_BANK_CODE = '377700'
export const DEMO_PASSWORD = 'kite-demo-2026'
const MAX_LIVE_ACCOUNTS = 5
const QUOTE_TTL = 30_000
const LOCK_MS = 15 * 60_000

export class Problem extends Error {
  constructor(
    readonly status: number,
    detail: string,
    readonly extra: Record<string, unknown> = {},
    readonly headers: Record<string, string> = {},
  ) {
    super(detail)
  }
}

export interface Actor {
  userId: string
  role: Role
  customerId: string | null
}

interface User {
  id: string
  email: string
  password: string
  role: Role
  customerId: string | null
  blocked: boolean
  createdAt: string
}
type AccountRow = Omit<Account, 'balance' | 'availableBalance'>
interface Posting {
  account: string
  minor: number
  currency: Currency
}
interface Operation {
  id: string
  type: OperationType
  at: string
  category: Category
  /** Для переказів — підпис для кожної зі сторін. */
  title: string
  counterTitle: string
  purpose: string
  postings: Posting[]
  reverses?: string
}
interface TransferRow extends Transfer {
  customerId: string
  key: string
  hash: string
  /** Гривневий еквівалент у копійках — для ліміту. */
  uahMinor: number
}
export interface State {
  users: User[]
  customers: Customer[]
  accounts: AccountRow[]
  operations: Operation[]
  transfers: TransferRow[]
  holds: { account: string; minor: number; merchant: string }[]
  cards: Card[]
  quotes: Quote[]
  usedQuotes: string[]
  audit: AuditEntry[]
  rates: Rate[]
  tariff: Tariff
  fx: FxSettings
  failures: Record<string, { count: number; lockedUntil: number }>
  /** Замість HttpOnly-cookie: хто увійшов. */
  sessionUserId: string | null
  ibanSeq: number
}

const kyivDay = (iso: string | number) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(new Date(iso))

/** Множення цілого на десяткову частку з округленням HALF_EVEN — без дробових чисел. */
export function mulHalfEven(minor: number, factor: string): number {
  const [int = '0', frac = ''] = factor.split('.')
  const scale = 10n ** BigInt(frac.length)
  const product = BigInt(minor) * BigInt(int + frac)
  const q = product / scale
  const twice = (product % scale) * 2n
  return Number(twice > scale || (twice === scale && q % 2n === 1n) ? q + 1n : q)
}

function paginate<T>(all: T[], page = 0, size = 25): Page<T> {
  return { items: all.slice(page * size, (page + 1) * size), page, size, total: all.length }
}

export class MockBank {
  constructor(
    readonly s: State,
    private readonly now: () => number = Date.now,
  ) {}

  private iso() {
    return new Date(this.now()).toISOString()
  }

  // ——— auth ———

  private session(user: User): Session {
    const customer = user.customerId ? `.${user.customerId}` : ''
    return {
      // Такий токен розуміє бекенд із профілем dev-auth.
      accessToken: `dev.${user.role}.${user.id}${customer}`,
      expiresInSeconds: 900,
      user: { userId: user.id, role: user.role, email: user.email, customerId: user.customerId },
    }
  }

  private isBlocked(user: User) {
    const customer = this.s.customers.find((c) => c.id === user.customerId)
    return user.blocked || customer?.accessStatus === 'BLOCKED'
  }

  login(rawEmail: string, password: string): Session {
    const email = rawEmail.trim().toLowerCase()
    const attempts = this.s.failures[email]
    if (attempts && attempts.lockedUntil > this.now()) {
      const seconds = Math.ceil((attempts.lockedUntil - this.now()) / 1000)
      throw new Problem(
        429,
        'Забагато спроб входу. Спробуйте пізніше',
        {},
        { 'Retry-After': String(seconds) },
      )
    }
    const user = this.s.users.find((u) => u.email === email)
    if (!user || user.password !== password) {
      // Після розблокування лічильник починається заново.
      const count = (attempts && !attempts.lockedUntil ? attempts.count : 0) + 1
      this.s.failures[email] = { count, lockedUntil: count >= 5 ? this.now() + LOCK_MS : 0 }
      if (count === 5) this.log(null, 'LOGIN_LOCKED_OUT', email, null, user?.customerId ?? null)
      throw new Problem(401, 'Неправильний email або пароль')
    }
    if (this.isBlocked(user)) throw new Problem(403, 'Доступ заблоковано, зверніться в підтримку')
    delete this.s.failures[email]
    this.s.sessionUserId = user.id
    return this.session(user)
  }

  refresh(): Session {
    const user = this.s.users.find((u) => u.id === this.s.sessionUserId)
    if (!user || this.isBlocked(user)) throw new Problem(401, 'Сеанс завершився')
    return this.session(user)
  }

  logout() {
    this.s.sessionUserId = null
  }

  staff(actor: Actor): StaffUser[] {
    this.requireAdmin(actor)
    return this.s.users.filter((u) => u.role !== 'CLIENT').map(this.staffView)
  }

  private staffView = (u: User): StaffUser => ({
    id: u.id,
    email: u.email,
    role: u.role as StaffUser['role'],
    status: u.blocked ? 'BLOCKED' : 'ACTIVE',
    createdAt: u.createdAt,
  })

  createStaff(actor: Actor, body: { email: string; password: string; role: StaffUser['role'] }) {
    this.requireAdmin(actor)
    const email = body.email.trim().toLowerCase()
    const errors: Record<string, string> = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Вкажіть email у форматі name@example.com'
    if (body.password.length < 10) errors.password = 'Щонайменше 10 символів'
    this.failIfInvalid(errors)
    if (this.s.users.some((u) => u.email === email))
      throw new Problem(409, 'Користувач із таким email уже існує')
    const user: User = {
      id: crypto.randomUUID(),
      email,
      password: body.password,
      role: body.role,
      customerId: null,
      blocked: false,
      createdAt: this.iso(),
    }
    this.s.users.push(user)
    this.log(actor, 'STAFF_CREATED', email, null, null)
    return this.staffView(user)
  }

  setStaffBlocked(actor: Actor, id: string, blocked: boolean, reason: string) {
    this.requireAdmin(actor)
    this.requireReason(reason)
    const user = this.s.users.find((u) => u.id === id && u.role !== 'CLIENT')
    if (!user) throw new Problem(404, 'Користувача не знайдено')
    if (id === actor.userId) throw new Problem(409, 'Заблокувати самого себе не можна')
    if (user.blocked === blocked) throw new Problem(409, 'Користувач уже в цьому стані')
    user.blocked = blocked
    this.log(actor, blocked ? 'STAFF_BLOCKED' : 'STAFF_UNBLOCKED', user.email, reason, null)
    return this.staffView(user)
  }

  // ——— customers ———

  register(r: Registration): { id: string } {
    const email = r.email.trim().toLowerCase()
    const errors: Record<string, string> = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Вкажіть email у форматі name@example.com'
    if (r.password.length < 10) errors.password = 'Щонайменше 10 символів'
    if (!r.firstName.trim()) errors.firstName = 'Вкажіть ім’я'
    if (!r.lastName.trim()) errors.lastName = 'Вкажіть прізвище'
    if (!/^\+380\d{9}$/.test(r.phone)) errors.phone = 'Вкажіть телефон у форматі +380 67 123 45 67'
    const adult = new Date(this.now())
    adult.setFullYear(adult.getFullYear() - 18)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.birthDate) || r.birthDate > kyivDay(adult.getTime()))
      errors.birthDate = 'Клієнтом можна стати з 18 років'
    this.failIfInvalid(errors)
    if (this.s.users.some((u) => u.email === email))
      throw new Problem(409, 'Клієнт із таким email уже існує')
    if (this.s.customers.some((c) => c.phone === r.phone))
      throw new Problem(409, 'Клієнт із таким телефоном уже існує')

    const id = crypto.randomUUID()
    this.s.customers.push({
      id,
      email,
      firstName: r.firstName.trim(),
      lastName: r.lastName.trim(),
      phone: r.phone,
      birthDate: r.birthDate,
      kycStatus: 'PENDING',
      accessStatus: 'ACTIVE',
      registeredAt: this.iso(),
    })
    this.s.users.push({
      id: crypto.randomUUID(),
      email,
      password: r.password,
      role: 'CLIENT',
      customerId: id,
      blocked: false,
      createdAt: this.iso(),
    })
    this.log(null, 'CUSTOMER_REGISTERED', email, null, id)
    return { id }
  }

  private customer(id: string): Customer {
    const c = this.s.customers.find((x) => x.id === id)
    if (!c) throw new Problem(404, 'Клієнта не знайдено')
    return c
  }

  me(actor: Actor) {
    return this.customer(this.requireClient(actor))
  }

  updateMe(actor: Actor, body: Partial<Customer>) {
    const c = this.me(actor)
    const errors: Record<string, string> = {}
    if (body.firstName !== undefined && !body.firstName.trim()) errors.firstName = 'Вкажіть ім’я'
    if (body.lastName !== undefined && !body.lastName.trim()) errors.lastName = 'Вкажіть прізвище'
    if (body.phone !== undefined && !/^\+380\d{9}$/.test(body.phone))
      errors.phone = 'Вкажіть телефон у форматі +380 67 123 45 67'
    this.failIfInvalid(errors)
    if (body.phone && this.s.customers.some((x) => x.id !== c.id && x.phone === body.phone))
      throw new Problem(409, 'Цей телефон уже використовує інший клієнт')
    c.firstName = body.firstName?.trim() ?? c.firstName
    c.lastName = body.lastName?.trim() ?? c.lastName
    c.phone = body.phone ?? c.phone
    return c
  }

  searchCustomers(
    actor: Actor,
    q: { query?: string; kyc?: string; access?: string; page?: number; size?: number },
  ) {
    this.requireStaff(actor)
    const text = q.query?.trim().toLowerCase() ?? ''
    const found = this.s.customers
      .filter(
        (c) =>
          (!q.kyc || c.kycStatus === q.kyc) &&
          (!q.access || c.accessStatus === q.access) &&
          `${c.firstName} ${c.lastName}|${c.email}|${c.phone}`.toLowerCase().includes(text),
      )
      .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
    return paginate(found, q.page, q.size)
  }

  getCustomer(actor: Actor, id: string) {
    this.requireStaff(actor)
    const c = this.customer(id)
    this.log(actor, 'CUSTOMER_VIEWED', this.name(c), null, id)
    return c
  }

  decideKyc(actor: Actor, id: string, status: 'VERIFIED' | 'REJECTED', reason: string) {
    this.requireStaff(actor)
    this.requireReason(reason)
    const c = this.customer(id)
    if (c.kycStatus !== 'PENDING')
      throw new Problem(409, 'Рішення щодо KYC уже ухвалено, змінити його не можна')
    c.kycStatus = status
    this.log(actor, `KYC_${status}`, this.name(c), reason, id)
    return c
  }

  setCustomerBlocked(actor: Actor, id: string, blocked: boolean, reason: string) {
    this.requireStaff(actor)
    this.requireReason(reason)
    const c = this.customer(id)
    const target = blocked ? 'BLOCKED' : 'ACTIVE'
    if (c.accessStatus === target)
      throw new Problem(409, blocked ? 'Клієнта вже заблоковано' : 'Клієнта не заблоковано')
    c.accessStatus = target
    this.log(actor, blocked ? 'CUSTOMER_BLOCKED' : 'CUSTOMER_UNBLOCKED', this.name(c), reason, id)
    // Розблокування рахунків не чіпає: оператор розморожує кожен окремо (CA-6).
    if (blocked)
      for (const a of this.s.accounts)
        if (a.customerId === id && a.status === 'OPEN') {
          a.status = 'FROZEN'
          a.freezeReason = reason
          this.log(null, 'ACCOUNT_FROZEN', shortIban(a.iban), reason, id)
        }
    return c
  }

  // ——— accounts + ledger ———

  private balance(accountId: string): number {
    let sum = 0
    for (const o of this.s.operations)
      for (const p of o.postings) if (p.account === accountId) sum += p.minor
    return sum
  }

  private held(accountId: string) {
    return this.s.holds.filter((h) => h.account === accountId).reduce((n, h) => n + h.minor, 0)
  }

  private accountView(a: AccountRow, actor: Actor): Account {
    const balance = this.balance(a.id)
    const { freezeReason, ...rest } = a
    return {
      ...rest,
      balance: money(balance, a.currency),
      availableBalance: money(balance - this.held(a.id), a.currency),
      ...(actor.role !== 'CLIENT' ? { freezeReason: freezeReason ?? null } : {}),
    }
  }

  /** Чужий рахунок для клієнта «не існує» — 404, а не 403. */
  private account(actor: Actor, id: string): AccountRow {
    const a = this.s.accounts.find(
      (x) => x.id === id && (actor.role !== 'CLIENT' || x.customerId === actor.customerId),
    )
    if (!a) throw new Problem(404, 'Рахунок не знайдено')
    return a
  }

  listAccounts(actor: Actor, customerId?: string): Account[] {
    const owner = actor.role === 'CLIENT' ? actor.customerId : customerId
    if (!owner) throw new Problem(400, 'Вкажіть клієнта')
    return this.s.accounts
      .filter((a) => a.customerId === owner)
      .sort(
        (a, b) =>
          Number(a.status === 'CLOSED') - Number(b.status === 'CLOSED') ||
          a.openedAt.localeCompare(b.openedAt),
      )
      .map((a) => this.accountView(a, actor))
  }

  getAccount(actor: Actor, id: string) {
    return this.accountView(this.account(actor, id), actor)
  }

  openAccount(actor: Actor, currency: Currency): Account {
    const customer = this.customer(this.requireClient(actor))
    if (!CURRENCIES.includes(currency)) throw new Problem(400, 'Оберіть валюту: UAH, USD або EUR')
    if (customer.kycStatus !== 'VERIFIED')
      throw new Problem(409, 'Щоб відкрити рахунок, потрібна верифікація')
    const live = this.s.accounts.filter(
      (a) => a.customerId === customer.id && a.status !== 'CLOSED',
    )
    if (live.length >= MAX_LIVE_ACCOUNTS)
      throw new Problem(409, `Можна мати до ${MAX_LIVE_ACCOUNTS} рахунків. Закрийте непотрібний`)
    const a: AccountRow = {
      id: crypto.randomUUID(),
      customerId: customer.id,
      iban: makeIban(KITE_BANK_CODE, String(26_200_000_000_000 + ++this.s.ibanSeq * 7919)),
      currency,
      status: 'OPEN',
      openedAt: this.iso(),
      freezeReason: null,
    }
    this.s.accounts.push(a)
    this.log(actor, 'ACCOUNT_OPENED', shortIban(a.iban), null, customer.id)
    return this.accountView(a, actor)
  }

  setFrozen(actor: Actor, id: string, frozen: boolean, reason: string) {
    this.requireStaff(actor)
    this.requireReason(reason)
    const a = this.account(actor, id)
    if (a.status !== (frozen ? 'OPEN' : 'FROZEN'))
      throw new Problem(
        409,
        a.status === 'CLOSED'
          ? 'Рахунок закрито'
          : frozen
            ? 'Рахунок уже заморожено'
            : 'Рахунок не заморожено',
      )
    if (!frozen && this.customer(a.customerId).accessStatus === 'BLOCKED')
      throw new Problem(409, 'Спершу розблокуйте клієнта')
    a.status = frozen ? 'FROZEN' : 'OPEN'
    a.freezeReason = frozen ? reason : null
    const action = frozen ? 'ACCOUNT_FROZEN' : 'ACCOUNT_UNFROZEN'
    this.log(actor, action, shortIban(a.iban), reason, a.customerId)
    return this.accountView(a, actor)
  }

  closeAccount(actor: Actor, id: string, reason?: string) {
    const a = this.account(actor, id)
    if (actor.role !== 'CLIENT') this.requireReason(reason ?? '')
    if (a.status === 'CLOSED') throw new Problem(409, 'Рахунок уже закрито')
    if (a.status === 'FROZEN' && actor.role === 'CLIENT')
      throw new Problem(409, 'Рахунок заморожено, зверніться в підтримку')
    if (this.held(id)) throw new Problem(409, 'Є незавершені карткові оплати')
    const balance = this.balance(id)
    if (balance)
      throw new Problem(
        409,
        `На рахунку є гроші: переведіть ${fromMinor(balance)} ${a.currency} на інший рахунок`,
      )
    a.status = 'CLOSED'
    for (const c of this.s.cards) if (c.accountId === id) c.status = 'CLOSED'
    this.log(actor, 'ACCOUNT_CLOSED', shortIban(a.iban), reason ?? null, a.customerId)
    return this.accountView(a, actor)
  }

  /** Єдиний вхід для запису грошей. Сума в кожній валюті мусить бути 0. */
  post(op: Omit<Operation, 'id' | 'at'> & { at?: string }): Operation {
    const sums = new Map<Currency, number>()
    for (const p of op.postings) sums.set(p.currency, (sums.get(p.currency) ?? 0) + p.minor)
    if ([...sums.values()].some((n) => n !== 0)) throw new Error('Проводки не сходяться в нуль')
    const saved: Operation = { ...op, id: crypto.randomUUID(), at: op.at ?? this.iso() }
    this.s.operations.push(saved)
    return saved
  }

  incoming(actor: Actor, iban: string, amount: Money) {
    this.requireAdmin(actor)
    const a = this.s.accounts.find((x) => x.iban === normalizeIban(iban))
    if (!a || a.status === 'CLOSED') throw new Problem(422, 'Рахунок не знайдено або закрито')
    if (a.currency !== amount.currency) throw new Problem(422, `Валюта рахунку — ${a.currency}`)
    const minor = this.positive(amount)
    this.post({
      type: 'INCOMING',
      category: 'INCOMING',
      title: 'Вхідний платіж',
      counterTitle: '',
      purpose: 'Поповнення рахунку',
      postings: [
        { account: `EXTERNAL-${a.currency}`, minor: -minor, currency: a.currency },
        { account: a.id, minor, currency: a.currency },
      ],
    })
    this.log(actor, 'TEST_INCOMING', shortIban(a.iban), null, a.customerId)
  }

  reverse(actor: Actor, id: string, reason: string) {
    this.requireStaff(actor)
    this.requireReason(reason)
    const op = this.s.operations.find((o) => o.id === id)
    if (!op) throw new Problem(404, 'Операцію не знайдено')
    if (op.type === 'REVERSAL') throw new Problem(409, 'Сторно не сторнують')
    if (this.s.operations.some((o) => o.reverses === id))
      throw new Problem(409, 'Операцію вже сторновано')
    for (const p of op.postings) {
      const a = this.s.accounts.find((x) => x.id === p.account)
      if (a && this.balance(a.id) - this.held(a.id) - p.minor < 0)
        throw new Problem(409, 'На рахунку отримувача вже не вистачає коштів для сторно')
    }
    const saved = this.post({
      type: 'REVERSAL',
      category: 'REVERSAL',
      title: `Сторно: ${op.title}`,
      counterTitle: `Сторно: ${op.counterTitle}`,
      purpose: reason,
      reverses: id,
      postings: op.postings.map((p) => ({ ...p, minor: -p.minor })),
    })
    const owner = this.s.accounts.find((a) => op.postings.some((p) => p.account === a.id))
    this.log(actor, 'OPERATION_REVERSED', op.title, reason, owner?.customerId ?? null)
    return { operationId: saved.id }
  }

  // ——— transfers ———

  private positive(m: Money): number {
    let minor = 0
    try {
      minor = toMinor(m.amount)
    } catch {
      /* нижче — та сама відповідь, що й на нуль */
    }
    if (minor <= 0) throw new Problem(400, 'Вкажіть суму більшу за 0, до двох знаків після коми')
    return minor
  }

  private route(actor: Actor, r: TransferRequest) {
    const customerId = this.requireClient(actor)
    const from = this.account(actor, r.fromAccountId)
    const iban = normalizeIban(r.toIban)
    const minor = this.positive(r.amount)
    if (!isValidIban(iban))
      throw new Problem(400, 'Перевірте IBAN: контрольна сума не збігається', {
        errors: [{ field: 'toIban', message: 'Перевірте IBAN: контрольна сума не збігається' }],
      })
    if (iban === from.iban) throw new Problem(400, 'Оберіть інший рахунок отримувача')
    if (r.amount.currency !== from.currency)
      throw new Problem(400, 'Валюта суми має збігатися з валютою рахунку')
    const internal = iban.slice(4, 10) === KITE_BANK_CODE
    const to = internal ? this.s.accounts.find((a) => a.iban === iban) : undefined
    const kind = !internal ? 'EXTERNAL' : to?.customerId === customerId ? 'OWN' : 'KITE'
    const fee =
      kind === 'EXTERNAL'
        ? Math.max(mulHalfEven(minor, this.s.tariff.feeRate), toMinor(this.s.tariff.feeMinimum))
        : 0
    return { customerId, from, to, iban, minor, kind, fee } as const
  }

  preview(actor: Actor, r: TransferRequest): TransferPreview {
    const { from, to, minor, kind, fee } = this.route(actor, r)
    if (kind === 'KITE' && !to) throw new Problem(422, 'Рахунок отримувача не знайдено')
    return {
      kind,
      amount: money(minor, from.currency),
      fee: money(fee, from.currency),
      total: money(minor + fee, from.currency),
      toCurrency: to?.currency ?? from.currency,
    }
  }

  private uah(minor: number, currency: Currency): number {
    return currency === 'UAH' ? minor : mulHalfEven(minor, this.market(currency, 'UAH'))
  }

  private usedToday(customerId: string): number {
    const today = kyivDay(this.now())
    return this.s.transfers
      .filter(
        (t) =>
          t.customerId === customerId &&
          t.status === 'COMPLETED' &&
          t.kind !== 'OWN' &&
          kyivDay(t.createdAt) === today,
      )
      .reduce((n, t) => n + t.uahMinor, 0)
  }

  limit(actor: Actor): LimitUsage {
    const used = this.usedToday(this.requireClient(actor))
    const daily = toMinor(this.s.tariff.dailyLimit.amount)
    return {
      dailyLimit: money(daily, 'UAH'),
      used: money(used, 'UAH'),
      available: money(Math.max(0, daily - used), 'UAH'),
    }
  }

  private transferView(t: TransferRow): Transfer {
    const { customerId: _c, key: _k, hash: _h, uahMinor: _u, ...view } = t
    return view
  }

  transfer(actor: Actor, r: TransferRequest, key: string | null): Transfer {
    if (!key?.trim()) throw new Problem(400, 'Потрібен заголовок Idempotency-Key')
    const customerId = this.requireClient(actor)
    const hash = JSON.stringify([
      r.fromAccountId,
      normalizeIban(r.toIban),
      r.amount.amount,
      r.amount.currency,
      r.purpose ?? '',
      r.quoteId ?? '',
    ])
    const before = this.s.transfers.find((t) => t.customerId === customerId && t.key === key)
    if (before) {
      if (before.hash !== hash) throw new Problem(422, 'Ключ уже використано з іншими даними')
      return this.outcome(before)
    }

    const { from, to, iban, minor, kind, fee } = this.route(actor, r)
    if ((r.purpose ?? '').length > 140) throw new Problem(400, 'Призначення — до 140 символів')
    const available = this.balance(from.id) - this.held(from.id)
    const uahMinor = this.uah(minor, from.currency)
    const limit = this.limit(actor)
    const toCurrency = to?.currency ?? from.currency
    const quote = this.s.quotes.find((q) => q.id === r.quoteId)

    let reason: string | null = null
    if (from.status === 'FROZEN') reason = 'Рахунок заморожено, зверніться в підтримку'
    else if (from.status === 'CLOSED') reason = 'Рахунок закрито'
    else if (kind !== 'EXTERNAL' && !to) reason = 'Рахунок отримувача не знайдено'
    else if (to?.status === 'CLOSED') reason = 'Рахунок отримувача закрито'
    else if (toCurrency !== from.currency) {
      if (!quote) reason = 'Валютний переказ — тільки за котируванням'
      else if (
        quote.from !== from.currency ||
        quote.to !== toCurrency ||
        toMinor(quote.sell.amount) !== minor ||
        this.s.usedQuotes.includes(quote.id)
      )
        reason = 'Котирування не підходить до цього переказу'
      else if (Date.parse(quote.expiresAt) <= this.now())
        reason = 'Курс застарів. Отримайте новий і спробуйте ще'
    }
    if (!reason && kind !== 'OWN' && uahMinor > toMinor(limit.available.amount))
      reason = `Добовий ліміт перевищено, сьогодні доступно ${limit.available.amount} UAH`
    if (!reason && minor + fee > available)
      reason = `Недостатньо коштів: доступно ${fromMinor(available)} ${from.currency}`

    const converted = toCurrency !== from.currency && quote ? quote : null
    const receivedMinor = converted ? toMinor(converted.buy.amount) : minor
    const purpose = r.purpose?.trim() ?? ''
    let operationId: string | null = null

    if (!reason) {
      const cur = from.currency
      const target = to?.id ?? `EXTERNAL-${cur}`
      const postings: Posting[] = [{ account: from.id, minor: -minor, currency: cur }]
      if (converted)
        postings.push(
          { account: `POSITION-${cur}`, minor, currency: cur },
          { account: `POSITION-${toCurrency}`, minor: -receivedMinor, currency: toCurrency },
        )
      postings.push({ account: target, minor: receivedMinor, currency: toCurrency })
      if (fee)
        postings.push(
          { account: from.id, minor: -fee, currency: cur },
          { account: `FEES-${cur}`, minor: fee, currency: cur },
        )
      operationId = this.post({
        type: 'TRANSFER',
        category: kind,
        title:
          kind === 'OWN'
            ? `На свій рахунок ${shortIban(iban)}`
            : `${kind === 'KITE' ? 'Клієнту Kite' : 'В інший банк'} ${shortIban(iban)}`,
        counterTitle:
          kind === 'OWN' ? `Зі свого рахунку ${shortIban(from.iban)}` : this.name(this.me(actor)),
        purpose,
        postings,
      }).id
      if (converted) this.s.usedQuotes.push(converted.id)
    }

    const row: TransferRow = {
      id: crypto.randomUUID(),
      kind,
      status: reason ? 'REJECTED' : 'COMPLETED',
      fromAccountId: from.id,
      fromIban: from.iban,
      toIban: iban,
      amount: money(minor, from.currency),
      fee: money(reason ? 0 : fee, from.currency),
      received: money(reason ? 0 : receivedMinor, toCurrency),
      rate: converted?.rate ?? null,
      purpose,
      rejectionReason: reason,
      operationId,
      createdAt: this.iso(),
      customerId,
      key,
      hash,
      uahMinor,
    }
    this.s.transfers.push(row)
    const action = reason ? 'TRANSFER_REJECTED' : 'TRANSFER_COMPLETED'
    this.log(actor, action, `${row.amount.amount} ${row.amount.currency}`, reason, customerId)
    return this.outcome(row)
  }

  /** Відхилений переказ збережено, але відповідь — 422; повтор ключа дає те саме. */
  private outcome(row: TransferRow): Transfer {
    if (row.status === 'REJECTED')
      throw new Problem(422, row.rejectionReason!, { transfer: this.transferView(row) })
    return this.transferView(row)
  }

  listTransfers(actor: Actor, page?: number, size?: number): Page<Transfer> {
    const customerId = this.requireClient(actor)
    const all = this.s.transfers
      .filter((t) => t.customerId === customerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((t) => this.transferView(t))
    return paginate(all, page, size)
  }

  getTariff(actor: Actor) {
    this.requireStaff(actor)
    return this.s.tariff
  }

  setTariff(actor: Actor, body: Tariff & { reason: string }) {
    this.requireAdmin(actor)
    this.requireReason(body.reason)
    this.s.tariff = {
      dailyLimit: body.dailyLimit,
      feeRate: Number(body.feeRate).toFixed(4),
      feeMinimum: fromMinor(toMinor(body.feeMinimum)),
      updatedAt: this.iso(),
    }
    this.log(actor, 'TARIFF_CHANGED', 'Тариф переказів', body.reason, null)
    return this.s.tariff
  }

  // ——— fx ———

  private market(from: Currency, to: Currency): string {
    const direct = this.s.rates.find((r) => r.from === from && r.to === to)
    if (direct) return direct.rate
    const toUah = (c: Currency) => (c === 'UAH' ? 1 : Number(this.market(c, 'UAH')))
    return (toUah(from) / toUah(to)).toFixed(6)
  }

  quote(actor: Actor, sell: Money, to: Currency): Quote {
    this.requireClient(actor)
    const minor = this.positive(sell)
    if (sell.currency === to) throw new Problem(400, 'Оберіть дві різні валюти')
    const rate = (Number(this.market(sell.currency, to)) * (1 - Number(this.s.fx.spread))).toFixed(
      6,
    )
    const buy = mulHalfEven(minor, rate)
    if (buy <= 0) throw new Problem(400, 'Сума замала для валютного переказу')
    const q: Quote = {
      id: crypto.randomUUID(),
      from: sell.currency,
      to,
      rate,
      sell: money(minor, sell.currency),
      buy: money(buy, to),
      expiresAt: new Date(this.now() + QUOTE_TTL).toISOString(),
    }
    this.s.quotes = [...this.s.quotes.slice(-20), q]
    return q
  }

  getFx(actor: Actor) {
    this.requireAdmin(actor)
    return this.s.fx
  }

  setFx(actor: Actor, body: FxSettings & { reason: string }) {
    this.requireAdmin(actor)
    this.requireReason(body.reason)
    this.s.fx = { spread: Number(body.spread).toFixed(4) }
    this.log(actor, 'SPREAD_CHANGED', 'Спред валют', body.reason, null)
    return this.s.fx
  }

  // ——— cards ———

  listCards(actor: Actor, customerId?: string): Card[] {
    const owner = actor.role === 'CLIENT' ? actor.customerId : customerId
    const mine = new Set(this.s.accounts.filter((a) => a.customerId === owner).map((a) => a.id))
    return this.s.cards.filter((c) => mine.has(c.accountId))
  }

  issueCard(actor: Actor, accountId: string): IssuedCard {
    this.requireClient(actor)
    const a = this.account(actor, accountId)
    if (a.status !== 'OPEN')
      throw new Problem(409, 'Картку можна випустити лише до відкритого рахунку')
    const body = `4${Array.from({ length: 14 }, () => Math.floor(Math.random() * 10)).join('')}`
    const pan = body + luhnDigit(body)
    const at = new Date(this.now())
    const card: Card = {
      id: crypto.randomUUID(),
      accountId,
      maskedPan: `**** **** **** ${pan.slice(-4)}`,
      expires: `${String(at.getMonth() + 1).padStart(2, '0')}/${String(at.getFullYear() + 4).slice(2)}`,
      status: 'ACTIVE',
      issuedAt: this.iso(),
    }
    this.s.cards.push(card)
    this.log(actor, 'CARD_ISSUED', card.maskedPan, null, a.customerId)
    return { card, pan }
  }

  setCardStatus(actor: Actor, id: string, status: Card['status']) {
    this.requireClient(actor)
    const card = this.listCards(actor).find((c) => c.id === id)
    if (!card) throw new Problem(404, 'Картку не знайдено')
    if (card.status === 'CLOSED') throw new Problem(409, 'Картку вже закрито')
    if (card.status === status) throw new Problem(409, 'Картка вже в цьому стані')
    card.status = status
    const action = { ACTIVE: 'CARD_UNFROZEN', FROZEN: 'CARD_FROZEN', CLOSED: 'CARD_CLOSED' }[status]
    this.log(actor, action, card.maskedPan, null, actor.customerId)
    return card
  }

  // ——— statements ———

  private lines(a: AccountRow): StatementLine[] {
    const reversed = new Set(this.s.operations.map((o) => o.reverses))
    const own = this.s.operations
      .filter((o) => o.postings.some((p) => p.account === a.id))
      .sort((x, y) => x.at.localeCompare(y.at))
    let balance = 0
    return own.map((o) => {
      const net = o.postings.reduce((n, p) => n + (p.account === a.id ? p.minor : 0), 0)
      const fee = o.postings.reduce((n, p) => n + (p.account.startsWith('FEES-') ? p.minor : 0), 0)
      balance += net
      // Першою завжди йде проводка ініціатора; решта бачить операцію з іншого боку.
      const initiator = o.postings[0]!.account === a.id || !o.counterTitle
      return {
        operationId: o.id,
        accountId: a.id,
        type: o.type,
        category: o.category,
        postedAt: o.at,
        title: initiator ? o.title : o.counterTitle,
        purpose: o.purpose,
        amount: money(net, a.currency),
        fee: money(initiator ? Math.abs(fee) : 0, a.currency),
        balanceAfter: money(balance, a.currency),
        reversed: reversed.has(o.id),
      }
    })
  }

  statement(actor: Actor, q: StatementQuery): Statement {
    const a = this.account(actor, q.accountId)
    const all = this.lines(a)
    const text = q.query?.trim().toLowerCase() ?? ''
    const before = all.filter((l) => q.from && kyivDay(l.postedAt) < q.from)
    const period = all.filter(
      (l) => (!q.from || kyivDay(l.postedAt) >= q.from) && (!q.to || kyivDay(l.postedAt) <= q.to),
    )
    const found = period.filter((l) => {
      const n = toMinor(l.amount.amount)
      return (
        (!q.direction || (q.direction === 'IN' ? n > 0 : n < 0)) &&
        `${l.title}|${l.purpose}`.toLowerCase().includes(text)
      )
    })
    const sum = (rows: StatementLine[], pick: (n: number) => boolean) =>
      money(
        rows
          .map((l) => toMinor(l.amount.amount))
          .filter(pick)
          .reduce((x, n) => x + n, 0),
        a.currency,
      )
    const opening = before.at(-1)?.balanceAfter ?? money(0, a.currency)
    return {
      ...paginate([...found].reverse(), q.page, q.size),
      opening,
      closing: period.at(-1)?.balanceAfter ?? opening,
      income: sum(period, (n) => n > 0),
      expense: sum(period, (n) => n < 0),
    }
  }

  statementCsv(actor: Actor, q: StatementQuery): string {
    const { items } = this.statement(actor, { ...q, page: 0, size: 10_000 })
    // «=…» на початку клітинки Excel виконав би як формулу.
    const cell = (v: string) => `"${v.replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`
    const rows = items.map((l) =>
      [
        l.postedAt,
        cell(l.title),
        cell(l.purpose),
        l.amount.amount,
        l.fee.amount,
        l.balanceAfter.amount,
        l.amount.currency,
      ].join(','),
    )
    return `\ufeffДата,Операція,Призначення,Сума,Комісія,Баланс,Валюта\n${rows.join('\n')}\n`
  }

  analytics(actor: Actor, accountId: string): Analytics {
    const a = this.account(actor, accountId)
    const lines = this.lines(a)
    const months = Array.from({ length: 6 }, (_, i) => {
      const [y = 0, m = 0] = kyivDay(this.now()).split('-').map(Number)
      const month = new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7)
      const of = lines
        .filter((l) => kyivDay(l.postedAt).startsWith(month))
        .map((l) => toMinor(l.amount.amount))
      const total = (rows: number[]) => fromMinor(Math.abs(rows.reduce((x, n) => x + n, 0)))
      return {
        month,
        income: total(of.filter((n) => n > 0)),
        expense: total(of.filter((n) => n < 0)),
      }
    })
    const from = months[0]!.month
    const byCategory = new Map<Category, number>()
    for (const l of lines) {
      const n = toMinor(l.amount.amount)
      if (n < 0 && kyivDay(l.postedAt).slice(0, 7) >= from)
        byCategory.set(l.category, (byCategory.get(l.category) ?? 0) - n)
    }
    const expenses = [...byCategory]
      .sort((x, y) => y[1] - x[1])
      .map(([category, n]) => ({ category, amount: fromMinor(n) }))
    return { currency: a.currency, months, expenses }
  }

  // ——— audit ———

  private name = (c: Customer) => `${c.firstName} ${c.lastName}`

  private log(
    actor: Actor | null,
    action: string,
    target: string,
    reason: string | null,
    customerId: string | null,
  ) {
    const user = this.s.users.find((u) => u.id === actor?.userId)
    this.s.audit.push({
      id: crypto.randomUUID(),
      at: this.iso(),
      actor: user?.email ?? 'SYSTEM',
      actorRole: actor?.role ?? 'SYSTEM',
      action,
      customerId,
      target,
      reason,
    })
  }

  listAudit(
    actor: Actor,
    q: { customerId?: string; query?: string; page?: number; size?: number },
  ) {
    // Оператор бачить журнал лише по клієнту, адмін — весь (матриця прав).
    if (q.customerId) this.requireStaff(actor)
    else this.requireAdmin(actor)
    const text = q.query?.trim().toLowerCase() ?? ''
    const found = this.s.audit
      .filter(
        (e) =>
          (!q.customerId || e.customerId === q.customerId) &&
          `${e.actor}|${e.action}|${e.target}|${e.reason ?? ''}`.toLowerCase().includes(text),
      )
      .reverse()
    return paginate(found, q.page, q.size)
  }

  // ——— права й перевірки ———

  private requireClient(actor: Actor): string {
    if (actor.role !== 'CLIENT' || !actor.customerId)
      throw new Problem(403, 'Дія доступна лише клієнту')
    return actor.customerId
  }
  private requireStaff(actor: Actor) {
    if (actor.role === 'CLIENT') throw new Problem(403, 'Дія доступна лише співробітнику банку')
  }
  private requireAdmin(actor: Actor) {
    if (actor.role !== 'ADMIN') throw new Problem(403, 'Дія доступна лише адміністратору')
  }
  private requireReason(reason: string) {
    this.failIfInvalid(reason?.trim() ? {} : { reason: 'Вкажіть причину' })
  }
  private failIfInvalid(errors: Record<string, string>) {
    const list = Object.entries(errors).map(([field, message]) => ({ field, message }))
    if (list.length) throw new Problem(400, 'Перевірте заповнені поля', { errors: list })
  }
}

function luhnDigit(body: string): number {
  const sum = [...body].reverse().reduce((acc, c, i) => {
    const n = Number(c) * (i % 2 ? 1 : 2)
    return acc + (n > 9 ? n - 9 : n)
  }, 0)
  return (10 - (sum % 10)) % 10
}
