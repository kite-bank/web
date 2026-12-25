import { http, HttpResponse, type HttpHandler } from 'msw'

import type { Currency, Money, Registration, StaffUser, Tariff, TransferRequest } from '@/api/types'

import { Problem, type Actor, type MockBank } from './bank'

type Method = 'get' | 'post' | 'put' | 'patch'

interface Ctx {
  bank: MockBank
  actor: Actor
  id: string
  q: Record<string, string>
  page: { page: number; size: number }
  request: Request
  // Тіло перевіряє сам банк; типи тут лише для читання.
  body: <T>() => Promise<T>
}
type Route = [Method, string, (c: Ctx) => unknown]

/**
 * Ендпоінти, які вже є на бекенді. У режимі VITE_API=mixed вони йдуть на localhost:8080, решта — в мок.
 * Реалізував ендпоінт — додай рядок сюди.
 */
export const READY = new Set([
  'GET /customers/me',
  'PATCH /customers/me',
  'GET /customers',
  'GET /customers/:id',
  'POST /customers/:id/kyc',
  'GET /fx/rates',
  'GET /transfers/tariff',
  'PUT /transfers/tariff',
])

type Reason = { reason: string }

// Порядок важливий: /customers/me — раніше за /customers/:id.
const routes: Route[] = [
  ['post', '/customers', async (c) => c.bank.register(await c.body<Registration>())],
  ['get', '/customers/me', (c) => c.bank.me(c.actor)],
  ['patch', '/customers/me', async (c) => c.bank.updateMe(c.actor, await c.body())],
  ['get', '/customers', (c) => c.bank.searchCustomers(c.actor, { ...c.q, ...c.page })],
  ['get', '/customers/:id', (c) => c.bank.getCustomer(c.actor, c.id)],
  [
    'post',
    '/customers/:id/kyc',
    async (c) => {
      const b = await c.body<{ status: 'VERIFIED' | 'REJECTED' } & Reason>()
      return c.bank.decideKyc(c.actor, c.id, b.status, b.reason)
    },
  ],
  ...(['block', 'unblock'] as const).flatMap((action): Route[] => [
    [
      'post',
      `/customers/:id/${action}`,
      async (c) =>
        c.bank.setCustomerBlocked(
          c.actor,
          c.id,
          action === 'block',
          (await c.body<Reason>()).reason,
        ),
    ],
    [
      'post',
      `/auth/staff/:id/${action}`,
      async (c) =>
        c.bank.setStaffBlocked(c.actor, c.id, action === 'block', (await c.body<Reason>()).reason),
    ],
  ]),
  ['get', '/auth/staff', (c) => c.bank.staff(c.actor)],
  [
    'post',
    '/auth/staff',
    async (c) =>
      c.bank.createStaff(
        c.actor,
        await c.body<{ email: string; password: string; role: StaffUser['role'] }>(),
      ),
  ],

  ['get', '/accounts', (c) => c.bank.listAccounts(c.actor, c.q.customerId)],
  [
    'post',
    '/accounts',
    async (c) => c.bank.openAccount(c.actor, (await c.body<{ currency: Currency }>()).currency),
  ],
  ['get', '/accounts/:id', (c) => c.bank.getAccount(c.actor, c.id)],
  [
    'post',
    '/accounts/:id/close',
    async (c) => c.bank.closeAccount(c.actor, c.id, (await c.body<Partial<Reason>>()).reason),
  ],
  ...(['freeze', 'unfreeze'] as const).flatMap((action): Route[] => [
    [
      'post',
      `/accounts/:id/${action}`,
      async (c) =>
        c.bank.setFrozen(c.actor, c.id, action === 'freeze', (await c.body<Reason>()).reason),
    ],
    [
      'post',
      `/cards/:id/${action}`,
      (c) => c.bank.setCardStatus(c.actor, c.id, action === 'freeze' ? 'FROZEN' : 'ACTIVE'),
    ],
  ]),

  [
    'post',
    '/operations/:id/reversal',
    async (c) => c.bank.reverse(c.actor, c.id, (await c.body<Reason>()).reason),
  ],
  [
    'post',
    '/test/incoming',
    async (c) => {
      const b = await c.body<{ iban: string; amount: Money }>()
      c.bank.incoming(c.actor, b.iban, b.amount)
    },
  ],

  [
    'post',
    '/transfers/preview',
    async (c) => c.bank.preview(c.actor, await c.body<TransferRequest>()),
  ],
  [
    'post',
    '/transfers',
    async (c) =>
      c.bank.transfer(
        c.actor,
        await c.body<TransferRequest>(),
        c.request.headers.get('Idempotency-Key'),
      ),
  ],
  ['get', '/transfers', (c) => c.bank.listTransfers(c.actor, c.page.page, c.page.size)],
  ['get', '/transfers/limit', (c) => c.bank.limit(c.actor)],
  ['get', '/transfers/tariff', (c) => c.bank.getTariff(c.actor)],
  [
    'put',
    '/transfers/tariff',
    async (c) => c.bank.setTariff(c.actor, await c.body<Tariff & Reason>()),
  ],

  ['get', '/fx/rates', (c) => c.bank.s.rates],
  [
    'post',
    '/fx/quotes',
    async (c) => {
      const b = await c.body<{ sell: Money; to: Currency }>()
      return c.bank.quote(c.actor, b.sell, b.to)
    },
  ],
  ['get', '/fx/settings', (c) => c.bank.getFx(c.actor)],
  [
    'put',
    '/fx/settings',
    async (c) => c.bank.setFx(c.actor, await c.body<{ spread: string } & Reason>()),
  ],

  ['get', '/cards', (c) => c.bank.listCards(c.actor, c.q.customerId)],
  [
    'post',
    '/cards',
    async (c) => c.bank.issueCard(c.actor, (await c.body<{ accountId: string }>()).accountId),
  ],
  ['post', '/cards/:id/close', (c) => c.bank.setCardStatus(c.actor, c.id, 'CLOSED')],

  ['get', '/statements', (c) => c.bank.statement(c.actor, { ...statementQuery(c), ...c.page })],
  ['get', '/statements/analytics', (c) => c.bank.analytics(c.actor, c.q.accountId ?? '')],
  [
    'get',
    '/statements/export',
    (c) => {
      if (c.q.format === 'pdf')
        throw new Problem(501, 'PDF з’явиться разом із бекендом виписок. Поки доступний CSV')
      return new HttpResponse(c.bank.statementCsv(c.actor, statementQuery(c)), {
        headers: { 'Content-Type': 'text/csv; charset=utf-8' },
      })
    },
  ],

  ['get', '/audit', (c) => c.bank.listAudit(c.actor, { ...c.q, ...c.page })],
]

function statementQuery({ q }: Ctx) {
  const { accountId = '', from, to, query, direction } = q
  return {
    accountId,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(query ? { query } : {}),
    ...(direction ? { direction: direction as 'IN' | 'OUT' } : {}),
  }
}

function parseActor(request: Request): Actor {
  const m = /^Bearer dev\.(CLIENT|OPERATOR|ADMIN)\.([\w-]+)(?:\.([\w-]+))?$/.exec(
    request.headers.get('Authorization') ?? '',
  )
  if (!m) throw new Problem(401, 'Потрібно увійти')
  return { role: m[1] as Actor['role'], userId: m[2]!, customerId: m[3] ?? null }
}

export function createHandlers(bank: MockBank, save: () => void, skipReady: boolean) {
  const respond = async (work: () => unknown) => {
    try {
      const result = await work()
      if (result instanceof Response) return result
      return result === undefined
        ? new HttpResponse(null, { status: 204 })
        : HttpResponse.json(result as object)
    } catch (e) {
      if (!(e instanceof Problem)) throw e
      return HttpResponse.json(
        { type: 'about:blank', status: e.status, detail: e.message, ...e.extra },
        { status: e.status, headers: { 'Content-Type': 'application/problem+json', ...e.headers } },
      )
    } finally {
      save()
    }
  }

  const open: HttpHandler[] = [
    http.post('/api/auth/login', ({ request }) =>
      respond(async () => {
        const b = (await request.json()) as { email: string; password: string }
        return bank.login(b.email, b.password)
      }),
    ),
    http.post('/api/auth/refresh', () => respond(() => bank.refresh())),
    http.post('/api/auth/logout', () => respond(() => bank.logout())),
  ]

  return open.concat(
    routes
      .filter(([method, path]) => !(skipReady && READY.has(`${method.toUpperCase()} ${path}`)))
      .map(([method, path, handle]) =>
        http[method](`/api${path}`, ({ request, params }) =>
          respond(() => {
            const q = Object.fromEntries(new URL(request.url).searchParams)
            const isPublic = path === '/customers' && method === 'post'
            return handle({
              bank,
              actor: isPublic
                ? { role: 'CLIENT', userId: '', customerId: null }
                : parseActor(request),
              id: String(params.id ?? ''),
              q,
              page: { page: Number(q.page ?? 0), size: Number(q.size ?? 25) },
              request,
              body: async <T>() => ((await request.json().catch(() => ({}))) ?? {}) as T,
            })
          }),
        ),
      ),
  )
}
