import { defineConfig, devices } from '@playwright/test'

/**
 * Parcours de bout en bout sur l'application construite (`npm run build` avant).
 * L'API est simulée dans chaque test (page.route) : le back n'a pas besoin de tourner.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    locale: 'fr-CI',
    timezoneId: 'Africa/Abidjan',
    trace: 'retain-on-failure',
  },
  // Un Android d'entrée de gamme : c'est l'appareil des réparateurs.
  projects: [{ name: 'android', use: { ...devices['Pixel 5'] } }],
  webServer: {
    command: 'npm run preview',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
})
