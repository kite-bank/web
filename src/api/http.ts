import type { Session } from './types'

/** Помилка API: ProblemDetail (RFC 9457) або збій мережі (status 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    detail: string,
    readonly fields: Record<string, string> = {},
    readonly retryAfter: number | null = null,
    /** Решта властивостей ProblemDetail, напр. transfer для відхиленого переказу. */
    readonly body: Record<string, unknown> = {},
  ) {
    super(detail)
  }
}

export const errorText = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Щось пішло не так. Спробуйте ще раз'

const FALLBACK: Record<number, string> = {
  0: 'Немає зв’язку з банком. Перевірте з’єднання і спробуйте ще',
  401: 'Сеанс завершився. Увійдіть ще раз',
  403: 'Недостатньо прав для цієї дії',
  404: 'Нічого не знайдено',
}

// Access-токен живе лише в пам'яті: зі сховища його прочитав би будь-який чужий скрипт.
let accessToken: string | null = null
let onExpired: () => void = () => {}
export const setAccessToken = (token: string | null) => (accessToken = token)
export const setExpiredHandler = (handler: () => void) => (onExpired = handler)

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH'
  body?: unknown
  query?: object
  headers?: Record<string, string>
  signal?: AbortSignal
}

async function send(path: string, o: Options): Promise<Response> {
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(o.query ?? {}))
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v))
  const headers: Record<string, string> = { Accept: 'application/json', ...o.headers }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  if (o.body !== undefined) headers['Content-Type'] = 'application/json'
  try {
    return await fetch(`/api${path}${query.size ? `?${query}` : ''}`, {
      method: o.method ?? 'GET',
      headers,
      credentials: 'same-origin',
      ...(o.body !== undefined ? { body: JSON.stringify(o.body) } : {}),
      ...(o.signal ? { signal: o.signal } : {}),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError(0, FALLBACK[0]!)
  }
}

async function toError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  const fields: Record<string, string> = {}
  if (Array.isArray(body.errors))
    for (const e of body.errors as { field: string; message: string }[])
      fields[e.field] ??= e.message
  const detail =
    typeof body.detail === 'string' && res.status < 500
      ? body.detail
      : (FALLBACK[res.status] ?? 'Банк тимчасово не відповідає. Спробуйте за хвилину')
  const retry = Number(res.headers.get('Retry-After'))
  return new ApiError(res.status, detail, fields, retry || null, body)
}

let refreshing: Promise<Session | null> | null = null
/** Нова пара токенів за refresh-cookie. Паралельні 401 чекають на один запит. */
export function refreshSession(): Promise<Session | null> {
  refreshing ??= (async () => {
    try {
      const res = await send('/auth/refresh', { method: 'POST' })
      if (!res.ok) {
        // 5xx — збій банку, а не кінець сеансу: інакше перезапуск бекенду викидав би всіх.
        if (res.status >= 500) throw await toError(res)
        return null
      }
      const session = (await res.json()) as Session
      setAccessToken(session.accessToken)
      return session
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

export async function raw(path: string, o: Options = {}): Promise<Response> {
  let res = await send(path, o)
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (await refreshSession()) res = await send(path, o)
    if (res.status === 401) onExpired()
  }
  if (!res.ok) throw await toError(res)
  return res
}

export async function api<T>(path: string, o: Options = {}): Promise<T> {
  const res = await raw(path, o)
  return (res.status === 204 ? undefined : await res.json()) as T
}
