import { api, raw } from './http'
import type * as T from './types'

type Id = string
const post = <R>(path: string, body?: unknown, headers?: Record<string, string>) =>
  api<R>(path, { method: 'POST', body, ...(headers ? { headers } : {}) })

/** Усі виклики бекенду. Нового fetch поза цим файлом не заводимо. */
export const auth = {
  login: (email: string, password: string) => post<T.Session>('/auth/login', { email, password }),
  logout: () => post<void>('/auth/logout'),
  staff: () => api<T.StaffUser[]>('/auth/staff'),
  createStaff: (body: { email: string; password: string; role: 'OPERATOR' | 'ADMIN' }) =>
    post<T.StaffUser>('/auth/staff', body),
  setStaffBlocked: (id: Id, blocked: boolean, reason: string) =>
    post<T.StaffUser>(`/auth/staff/${id}/${blocked ? 'block' : 'unblock'}`, { reason }),
}

export const customers = {
  register: (body: T.Registration) => post<{ id: Id }>('/customers', body),
  me: () => api<T.Customer>('/customers/me'),
  updateMe: (body: Partial<Pick<T.Customer, 'firstName' | 'lastName' | 'phone'>>) =>
    api<T.Customer>('/customers/me', { method: 'PATCH', body }),
  search: (query: {
    query?: string
    kyc?: T.KycStatus | null
    access?: T.AccessStatus | null
    page?: number
    size?: number
  }) => api<T.Page<T.Customer>>('/customers', { query }),
  get: (id: Id) => api<T.Customer>(`/customers/${id}`),
  decideKyc: (id: Id, status: 'VERIFIED' | 'REJECTED', reason: string) =>
    post<T.Customer>(`/customers/${id}/kyc`, { status, reason }),
  setBlocked: (id: Id, blocked: boolean, reason: string) =>
    post<T.Customer>(`/customers/${id}/${blocked ? 'block' : 'unblock'}`, { reason }),
}

export const accounts = {
  /** Клієнт бачить свої; співробітник передає customerId. */
  list: (customerId?: Id) => api<T.Account[]>('/accounts', { query: { customerId } }),
  get: (id: Id) => api<T.Account>(`/accounts/${id}`),
  open: (currency: T.Currency) => post<T.Account>('/accounts', { currency }),
  /** Причина обов'язкова лише для співробітника. */
  close: (id: Id, reason?: string) => post<T.Account>(`/accounts/${id}/close`, { reason }),
  freeze: (id: Id, reason: string) => post<T.Account>(`/accounts/${id}/freeze`, { reason }),
  unfreeze: (id: Id, reason: string) => post<T.Account>(`/accounts/${id}/unfreeze`, { reason }),
}

export const ledger = {
  reverse: (operationId: Id, reason: string) =>
    post<{ operationId: Id }>(`/operations/${operationId}/reversal`, { reason }),
  /** Імітація вхідного платежу: лише ADMIN, для демо й тестів. */
  incoming: (iban: string, amount: T.Money) => post<void>('/test/incoming', { iban, amount }),
}

export const transfers = {
  preview: (body: T.TransferRequest) => post<T.TransferPreview>('/transfers/preview', body),
  create: (body: T.TransferRequest, idempotencyKey: string) =>
    post<T.Transfer>('/transfers', body, { 'Idempotency-Key': idempotencyKey }),
  list: (query: { page?: number; size?: number }) =>
    api<T.Page<T.Transfer>>('/transfers', { query }),
  limit: () => api<T.LimitUsage>('/transfers/limit'),
  tariff: () => api<T.Tariff>('/transfers/tariff'),
  setTariff: (body: Omit<T.Tariff, 'updatedAt'> & { reason: string }) =>
    api<T.Tariff>('/transfers/tariff', { method: 'PUT', body }),
}

export const fx = {
  rates: () => api<T.Rate[]>('/fx/rates'),
  quote: (sell: T.Money, to: T.Currency) => post<T.Quote>('/fx/quotes', { sell, to }),
  settings: () => api<T.FxSettings>('/fx/settings'),
  setSettings: (body: T.FxSettings & { reason: string }) =>
    api<T.FxSettings>('/fx/settings', { method: 'PUT', body }),
}

export const cards = {
  list: (customerId?: Id) => api<T.Card[]>('/cards', { query: { customerId } }),
  issue: (accountId: Id) => post<T.IssuedCard>('/cards', { accountId }),
  freeze: (id: Id) => post<T.Card>(`/cards/${id}/freeze`),
  unfreeze: (id: Id) => post<T.Card>(`/cards/${id}/unfreeze`),
  close: (id: Id) => post<T.Card>(`/cards/${id}/close`),
}

export const statements = {
  get: (query: T.StatementQuery, signal?: AbortSignal) =>
    api<T.Statement>('/statements', { query, ...(signal ? { signal } : {}) }),
  analytics: (accountId: Id) => api<T.Analytics>('/statements/analytics', { query: { accountId } }),
  export: async (query: T.StatementQuery, format: 'csv' | 'pdf') =>
    (await raw('/statements/export', { query: { ...query, format } })).blob(),
}

export const audit = {
  list: (query: { customerId?: Id; query?: string; page?: number; size?: number }) =>
    api<T.Page<T.AuditEntry>>('/audit', { query }),
}
