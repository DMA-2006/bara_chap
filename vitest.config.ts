import { fileURLToPath, URL } from 'node:url'

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Séparé de vite.config.ts : ni PWA ni génération des routes pendant les tests.
export default defineConfig({
  plugins: [react()],
  define: { __VERSION_APPLICATION__: JSON.stringify('test') },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    // Les parcours saisis au clavier (userEvent) prennent 2 à 3 s dans jsdom, davantage au
    // premier lancement quand tout se compile : 5 s par défaut ne laisse pas assez de marge.
    testTimeout: 15_000,
  },
})
