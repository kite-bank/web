import { setupWorker } from 'msw/browser'

import { MockBank, type State } from './bank'
import { createHandlers } from './handlers'
import { seed } from './seed'

// Стан живе в sessionStorage: переживає F5, а нова вкладка починає з чистих демо-даних.
const KEY = 'kite-mock-v2'

function load(): State {
  try {
    const saved = sessionStorage.getItem(KEY)
    if (saved) return JSON.parse(saved) as State
  } catch {
    /* пошкоджений стан — почнемо з початкового */
  }
  return seed()
}

export async function startMocks(mode: 'mock' | 'mixed') {
  const bank = new MockBank(load())
  const save = () => sessionStorage.setItem(KEY, JSON.stringify(bank.s))
  await setupWorker(...createHandlers(bank, save, mode === 'mixed')).start({
    quiet: true,
    onUnhandledFrame: 'bypass',
  })
}
