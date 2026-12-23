import { expect, type Page, test } from '@playwright/test'

// Ce parcours remet le guidage, coupé partout ailleurs (playwright.config.ts).
test.use({ storageState: { cookies: [], origins: [] } })

const MOI = {
  utilisateur: {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'awa@exemple.ci',
    telephone: '+2250700000000',
    nom: 'Awa Koné',
    role: 'client',
    actif: true,
    cree_le: '2026-12-01T08:00:00Z',
  },
  entreprise: null,
  reparateur: null,
  est_client: true,
  est_prestataire: false,
  type_compte: 'particulier',
  a_code_secret: true,
  a_photo: false,
  photo_url: null,
}

async function connecter(page: Page) {
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/moi', (route) => route.fulfill({ json: MOI }))
  await page.goto('/')
  await page.evaluate(
    () =>
      new Promise<void>((fin) => {
        const ouverture = indexedDB.open('barachap-session')
        ouverture.onupgradeneeded = () => ouverture.result.createObjectStore('cles')
        ouverture.onsuccess = () => {
          const transaction = ouverture.result.transaction('cles', 'readwrite')
          transaction.objectStore('cles').put('jeton-e2e', 'jeton')
          transaction.oncomplete = () => fin()
        }
      }),
  )
}

test('au premier lancement, la bienvenue se parcourt puis ne revient plus ; l’aide reste à portée', async ({
  page,
}) => {
  await connecter(page)
  await page.goto('/client')

  const bienvenue = page.getByRole('dialog', { name: 'Bienvenue sur BARA’CHAP' })
  await expect(bienvenue).toBeVisible()
  await expect(bienvenue.getByRole('heading', { name: 'Dites ce qu’il vous faut' })).toBeVisible()
  await bienvenue.getByRole('button', { name: 'Suivant' }).click()
  await expect(bienvenue.getByRole('heading', { name: 'On trouve un pro près de chez vous' })).toBeInViewport()
  await bienvenue.getByRole('button', { name: 'Suivant' }).click()
  await bienvenue.getByRole('button', { name: 'C’est parti' }).click()
  await expect(bienvenue).toBeHidden()

  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Bienvenue sur BARA’CHAP' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Aide', exact: true }).click()
  const aide = page.getByRole('dialog', { name: 'Besoin d’aide ?' })
  await expect(aide).toBeVisible()
  await aide.getByText('Comment demander un pro ?').click()
  await expect(aide.getByText(/bouton rouge « Exposer »/)).toBeVisible()
  await aide.getByRole('button', { name: 'Fermer' }).click()
  await expect(aide).toBeHidden()
})

test('« Passer » ferme la bienvenue tout de suite', async ({ page }) => {
  await connecter(page)
  await page.goto('/client')
  await page.getByRole('button', { name: 'Passer' }).click()
  await expect(page.getByRole('dialog', { name: 'Bienvenue sur BARA’CHAP' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Pros', exact: true })).toBeVisible()
})
