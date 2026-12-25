import '@kite-post/ui/style.css'
import './main.css'

import { createApp } from 'vue'

import App from './App.vue'
import { router } from './router'

async function start() {
  const mode = import.meta.env.VITE_API ?? (import.meta.env.DEV ? 'mock' : 'real')
  // Динамічний імпорт: у режимі real мок навіть не завантажується.
  if (mode !== 'real') await (await import('./mocks/browser')).startMocks(mode)
  createApp(App).use(router).mount('#app')
}
void start()
