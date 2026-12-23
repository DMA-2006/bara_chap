import { expect, test } from '@playwright/test'

test("un visiteur arrive sur l'accueil, installable en PWA", async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Exposez-le')
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1)

  await page.getByRole('link', { name: 'Se connecter' }).first().click()
  await expect(page).toHaveURL(/\/connexion$/)
  await expect(page.getByLabel('Adresse e-mail')).toBeVisible()
  await page.getByRole('link', { name: 'Créer un compte' }).click()
  await expect(page).toHaveURL(/\/inscription$/)
  await expect(page.getByRole('heading', { name: 'Créer un compte' })).toBeVisible()
})

test("un jeton périmé n'empêche pas de voir l'accueil", async ({ page }) => {
  await page.route('**/api/v1/moi', (route) =>
    route.fulfill({ status: 401, json: { detail: 'Session expirée', code: 'non_authentifie' } }),
  )
  await page.goto('/')
  await page.evaluate(
    () =>
      new Promise<void>((fin) => {
        const ouverture = indexedDB.open('barachap-session')
        ouverture.onupgradeneeded = () => ouverture.result.createObjectStore('cles')
        ouverture.onsuccess = () => {
          const transaction = ouverture.result.transaction('cles', 'readwrite')
          transaction.objectStore('cles').put('jeton-perime', 'jeton')
          transaction.oncomplete = () => fin()
        }
      }),
  )

  await page.reload()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('link', { name: 'Se connecter' }).first()).toBeVisible()
})

test('un client se connecte et arrive dans son espace', async ({ page }) => {
  await page.route('**/api/v1/auth/connexion', (route) =>
    route.fulfill({
      json: {
        inscription_requise: false,
        jeton: 'jeton-e2e',
        utilisateur: {
          id: '00000000-0000-0000-0000-000000000001',
          email: 'awa@exemple.ci',
          telephone: '+2250700000000',
          nom: 'Awa Koné',
          role: 'client',
          actif: true,
          cree_le: '2026-12-01T08:00:00Z',
        },
      },
    }),
  )
  await page.route('**/api/v1/moi', (route) =>
    route.fulfill({
      json: {
        utilisateur: {
          id: '00000000-0000-0000-0000-000000000001',
          email: 'awa@exemple.ci',
          telephone: '+2250700000000',
          nom: 'Awa Koné',
          role: 'client',
          actif: true,
          cree_le: '2026-12-01T08:00:00Z',
        },
        entreprise: {
          id: '00000000-0000-0000-0000-000000000002',
          nom: 'Maquis Chez Awa',
          commune: 'cocody',
          adresse: 'Riviera 2',
          contact_facturation: 'Comptabilité',
        },
      },
    }),
  )

  await page.route('**/api/v1/demandes?*', (route) => route.fulfill({ json: [] }))

  await page.goto('/connexion')
  await page.getByLabel('Adresse e-mail').fill('awa@exemple.ci')
  await page.getByLabel('Mot de passe', { exact: true }).fill('Lagune2026')
  await page.getByRole('button', { name: 'Se connecter' }).click()

  await expect(page).toHaveURL(/\/client$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour')
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible()
})
