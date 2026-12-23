import { expect, type Page, test } from '@playwright/test'

const UTILISATEUR = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'awa@exemple.ci',
  telephone: '+2250700000000',
  nom: 'Awa Koné',
  role: 'client',
  actif: true,
  cree_le: '2026-12-01T08:00:00Z',
}
const MOI = {
  utilisateur: UTILISATEUR,
  entreprise: {
    id: 'e1',
    nom: 'Maquis Chez Awa',
    commune: 'cocody',
    adresse: 'Riviera 2',
    contact_facturation: 'Comptabilité',
  },
}
const DEMANDE = {
  id: 'd-1',
  reference: 'D-2026-000001',
  categorie: 'plomberie',
  urgence: 'urgente',
  description: 'Fuite sous l’évier de la cuisine',
  statut: 'NOUVELLE',
  commune: 'cocody',
  cree_le: '2026-12-10T09:00:00Z',
}
// Une image PNG de 1 pixel.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

/**
 * Faux back : enregistre ce que l'application lui envoie. Les routes simulées répondent
 * même quand le navigateur est « hors ligne » : `reseau.coupe` fait échouer les requêtes.
 */
async function simulerBack(page: Page) {
  const recus: { methode: string; chemin: string; corps: string }[] = []
  const reseau = { coupe: false }
  let demandes: unknown[] = []
  await page.route('**/api/v1/**', async (route) => {
    if (reseau.coupe) return route.abort('internetdisconnected')
    const requete = route.request()
    const chemin = new URL(requete.url()).pathname
    const methode = requete.method()
    if (methode !== 'GET') recus.push({ methode, chemin, corps: requete.postData() ?? '' })

    if (chemin === '/api/v1/moi') return route.fulfill({ json: MOI })
    if (chemin === '/api/v1/demandes' && methode === 'GET') return route.fulfill({ json: demandes })
    if (chemin === '/api/v1/demandes' && methode === 'POST') {
      demandes = [DEMANDE]
      return route.fulfill({ status: 201, json: DEMANDE })
    }
    if (chemin.endsWith('/pieces-jointes') && methode === 'POST') {
      return route.fulfill({
        status: 201,
        json: { id: 'p-1', type: 'photo', type_mime: 'image/jpeg', taille: 10, phase: 'demande', cree_le: '' },
      })
    }
    if (chemin.endsWith('/localisation') && methode === 'PUT') return route.fulfill({ json: {} })
    return route.fulfill({ status: 404, json: { detail: 'Introuvable', code: 'introuvable' } })
  })
  return { recus, reseau }
}

async function connecter(page: Page) {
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

test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: 5.3599517, longitude: -3.9715851 },
})

test('un client crée une demande sans réseau ; elle part au retour du réseau', async ({ page, context }) => {
  const { recus, reseau } = await simulerBack(page)
  await connecter(page)
  await page.goto('/client')
  await expect(page.getByText('Aucune demande en cours')).toBeVisible()

  // Le gros bouton rond de la barre d'onglets, puis une question par écran.
  await page.getByRole('link', { name: 'Exposer', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Quel service ?' })).toBeVisible()
  await page.getByText('Plomberie', { exact: true }).click()
  await page.getByLabel('Que se passe-t-il ?').fill(DEMANDE.description)
  await page.getByLabel('Ajouter des photos').setInputFiles({ name: 'fuite.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.getByRole('button', { name: 'Retirer la photo' })).toBeVisible()
  await page.getByRole('button', { name: 'Continuer' }).click()

  // Où ? : l'épingle se pose sur la carte intégrée, la commune est détectée.
  await page.getByRole('button', { name: 'Ma position' }).click()
  await expect(page.getByRole('button', { name: /Copier/ })).toBeVisible()
  await page.getByLabel('Quartier').fill('Riviera 2')
  await page.getByRole('button', { name: 'Continuer' }).click()

  await page.getByText('Urgente', { exact: true }).click()
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(page.getByRole('heading', { name: 'On vérifie ?' })).toBeVisible()

  // Le réseau tombe juste avant l'envoi.
  reseau.coupe = true
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Envoyer la demande' }).click()
  await expect(page.getByText('C’est noté !')).toBeVisible()

  await expect(page).toHaveURL(/\/client$/)
  await expect(page.getByText('Demande : Plomberie')).toBeVisible()
  await expect(page.getByText('En attente d’envoi')).toBeVisible()
  await expect(page.getByText('1 fichier joint')).toBeVisible()
  expect(recus).toEqual([])

  reseau.coupe = false
  await context.setOffline(false)

  await expect(page.getByText('D-2026-000001')).toBeVisible()
  await expect(page.getByText('En attente d’envoi')).toHaveCount(0)
  expect(recus.map(({ methode, chemin }) => `${methode} ${chemin}`)).toEqual([
    'POST /api/v1/demandes',
    'POST /api/v1/demandes/d-1/pieces-jointes',
    'PUT /api/v1/demandes/d-1/localisation',
  ])
  expect(JSON.parse(recus[2]!.corps)).toMatchObject({ latitude: 5.359952, longitude: -3.971585, adresse: 'Riviera 2' })
})
