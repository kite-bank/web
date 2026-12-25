import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5180,
    strictPort: true,
    // Запити йдуть на той самий origin, тож CORS і SameSite-cookie не заважають.
    proxy: { '/api': 'http://localhost:8080' },
  },
  test: { include: ['src/**/*.test.ts'] },
})
