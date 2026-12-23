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

async function simulerApi(page: Page, corps: unknown[]) {
  // Tout le reste de l'espace : des listes vides suffisent.
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/auth/code', (route) =>
    route.fulfill({ status: 202, json: { detail: 'Code envoyé par e-mail' } }),
  )
  await page.route('**/api/v1/auth/verifier', (route) =>
    route.fulfill({ json: { inscription_requise: true, jeton_inscription: 'jeton-inscription' } }),
  )
  await page.route('**/api/v1/auth/creer-compte', async (route) => {
    corps.push(route.request().postDataJSON())
    await route.fulfill({
      status: 201,
      json: { inscription_requise: false, jeton: 'jeton-e2e', utilisateur: UTILISATEUR },
    })
  })
  await page.route('**/api/v1/moi', (route) =>
    route.fulfill({
      json: {
        utilisateur: UTILISATEUR,
        entreprise: {
          id: '00000000-0000-0000-0000-000000000002',
          type_client: 'particulier',
          nom: 'Awa Koné',
          commune: 'cocody',
          adresse: 'Riviera 2',
          contact_facturation: 'Awa Koné, awa@exemple.ci',
        },
        reparateur: null,
        est_client: true,
        est_prestataire: false,
        type_compte: 'particulier',
        a_code_secret: true,
        a_photo: false,
        photo_url: null,
      },
    }),
  )
}

test('un particulier crée son compte en étapes courtes et arrive dans son espace', async ({ page }) => {
  const corps: unknown[] = []
  await simulerApi(page, corps)
  await page.goto('/inscription')
  const continuer = page.getByRole('button', { name: 'Continuer' })

  await page.getByRole('radio', { name: /Particulier/ }).click()
  await continuer.click()
  await page.getByRole('checkbox', { name: /Trouver des prestataires/ }).click()
  await continuer.click()

  await page.getByLabel('Nom et prénom').fill('Awa Koné')
  await page.getByLabel('Téléphone').fill('07 00 00 00 00')
  await page.getByLabel('Adresse e-mail').fill('awa@exemple.ci')
  await page.getByLabel('Mot de passe', { exact: true }).fill('Lagune2026')
  await page.getByLabel('Confirmez le mot de passe').fill('Lagune2026')
  await continuer.click()

  await page.getByLabel('Ville ou commune').selectOption('cocody')
  await page.getByLabel('Quartier ou repère').fill('Riviera 2')
  await continuer.click()

  await expect(page.getByRole('heading', { name: 'Choisissez votre code secret' })).toBeVisible()
  for (const chiffre of '2580') await page.getByRole('button', { name: chiffre, exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Confirmez votre code secret' })).toBeVisible()
  for (const chiffre of '2580') await page.getByRole('button', { name: chiffre, exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Confirmez votre e-mail' })).toBeVisible()
  await page.getByLabel('Code reçu').fill('123456')
  await page.getByRole('button', { name: 'Créer mon compte' }).click()

  await expect(page.getByRole('heading', { name: 'Bienvenue, Awa !' })).toBeVisible()
  expect(corps).toEqual([
    expect.objectContaining({
      type_compte: 'particulier',
      client: true,
      prestataire: false,
      code_secret: '2580',
      commune: 'cocody',
      adresse: 'Riviera 2',
    }),
  ])
  await page.getByRole('button', { name: 'Accéder à mon espace' }).click()
  await expect(page).toHaveURL(/\/client$/)
})

test('« Proposer mes services » pré-coche la bonne case', async ({ page }) => {
  await page.goto('/inscription?profil=prestataire')
  await page.getByRole('radio', { name: /Entreprise/ }).click()
  await page.getByRole('button', { name: 'Continuer' }).click()
  await expect(page.getByRole('checkbox', { name: /Proposer mes services/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('checkbox', { name: /Trouver des prestataires/ })).toHaveAttribute(
    'aria-checked',
    'false',
  )
})
