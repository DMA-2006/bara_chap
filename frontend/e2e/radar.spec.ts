import { expect, type Page, test } from '@playwright/test'

// « Vous » à Yopougon ; l'API et les tuiles de la carte sont simulées.
test.use({ geolocation: { latitude: 5.3364, longitude: -4.089 }, permissions: ['geolocation'] })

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

const pro = (n: number, nom: string, metier: string, distance_km: number, latitude: number, longitude: number) => ({
  id: `00000000-0000-0000-0000-00000000010${n}`,
  nom,
  metiers: [metier],
  communes: ['yopougon'],
  description: null,
  disponible: true,
  horaires: [],
  telephone: '+2250700000021',
  a_photo: false,
  nb_missions_terminees: 3,
  membre_depuis: '2026-01-10T08:00:00Z',
  badges: ['valide'],
  distance_km,
  distance_approx: false,
  position_approx: { latitude, longitude },
})

const PROS = [
  pro(1, 'Koné Plomberie', 'plomberie', 0.8, 5.342, -4.084),
  pro(2, 'Yao Électricité', 'electricite', 2.4, 5.33, -4.07),
  pro(3, 'Awa Peinture', 'peinture', 4.1, 5.36, -4.115),
]

async function connecter(page: Page) {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/moi', (route) => route.fulfill({ json: MOI }))
  await page.route('**/api/v1/prestataires?**', (route) => route.fulfill({ json: PROS }))
  await page.route('**/api/v1/geo/commune**', (route) =>
    route.fulfill({
      json: { commune: 'yopougon', libelle: 'Yopougon', ville: 'Abidjan', distance_km: 0.6, dans_le_pays: true },
    }),
  )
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

test('le radar émet, trouve les pros autour de moi, attend qu’on demande la liste, puis la carte', async ({ page }) => {
  await connecter(page)
  await page.goto('/client/prestataires')
  await page.getByRole('link', { name: /Chercher près de moi/ }).click()

  // Le radar émet, puis les pros s'allument un par un et le compteur monte.
  const radar = page.getByRole('dialog', { name: /Radar/ })
  await expect(radar).toBeVisible()
  await expect(radar.getByRole('heading', { name: '3 pros trouvés' })).toBeVisible({ timeout: 8_000 })

  // La recherche finie, le radar reste là et propose la liste.
  const voir = radar.getByRole('button', { name: 'Voir les 3 pros' })
  await expect(voir).toBeVisible({ timeout: 5_000 })
  await expect(voir).toBeFocused()
  await page.waitForTimeout(1_500)
  await expect(radar).toBeVisible()

  // La liste monte : du plus proche au plus loin.
  await voir.click()
  await expect(page.getByRole('heading', { name: '3 pros près de vous' })).toBeVisible()
  await expect(radar).toBeHidden()
  await expect(page.getByText('à 800 m')).toBeVisible()
  await page.getByRole('button', { name: '3 km', exact: true }).click()
  await expect(page.getByRole('heading', { name: '2 pros près de vous' })).toBeVisible()

  await page.getByRole('button', { name: 'Carte', exact: true }).click()
  await expect(page.getByRole('region', { name: /Carte des pros/ })).toBeVisible()
  await page.getByRole('button', { name: 'Koné Plomberie' }).click()
  await expect(page.getByRole('link', { name: 'Koné Plomberie', exact: true })).toBeVisible()
})

test('si l’API est lente, le radar continue d’émettre jusqu’à la réponse', async ({ page }) => {
  await connecter(page)
  await page.route('**/api/v1/prestataires?**', async (route) => {
    // Bien plus long que l'attente du test : la réponse ne peut pas arriver pendant la vérification.
    await new Promise((fin) => setTimeout(fin, 6_000))
    await route.fulfill({ json: PROS })
  })
  await page.goto('/client/prestataires/radar')
  const radar = page.getByRole('dialog', { name: /Radar/ })
  await expect(radar.getByRole('heading', { name: 'Recherche en cours…' })).toBeVisible()
  await page.waitForTimeout(3_000)
  await expect(radar.getByRole('heading', { name: 'Recherche en cours…' })).toBeVisible()
  await radar.getByRole('button', { name: 'Voir les 3 pros' }).click({ timeout: 15_000 })
  await expect(page.getByRole('heading', { name: '3 pros près de vous' })).toBeVisible()
})

test('sans GPS, on choisit sa commune', async ({ page, context }) => {
  await context.clearPermissions()
  // Chromium sans permission laisse la question ouverte : on répond « refusé ».
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_succes, echec) =>
      echec?.({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: '' })
  })
  await connecter(page)
  await page.goto('/client/prestataires/radar')
  await expect(page.getByRole('heading', { name: 'Où êtes-vous ?' })).toBeVisible()
  await page.getByRole('button', { name: 'Choisir ma commune' }).click()
  await page.getByRole('button', { name: 'Yopougon', exact: true }).click()
  await page.getByRole('button', { name: 'Voir les 3 pros' }).click({ timeout: 20_000 })
  await expect(page.getByRole('heading', { name: '3 pros près de vous' })).toBeVisible()
})
