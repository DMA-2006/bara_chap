import { screen } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fermerSession, jetonCourant } from '@/lib/session'
import { serveur, url } from '@/test/serveur'

import { FormulaireInscription } from './FormulaireInscription'
import { afficher, UTILISATEUR } from './test-acces'

type Utilisateur = ReturnType<typeof userEvent.setup>

const continuer = (u: Utilisateur) => u.click(screen.getByRole('button', { name: 'Continuer' }))

async function choisirProfil(u: Utilisateur, type: RegExp, objectifs: string[]) {
  await u.click(screen.getByRole('radio', { name: type }))
  await continuer(u)
  for (const objectif of objectifs) await u.click(await screen.findByRole('checkbox', { name: new RegExp(objectif) }))
  await continuer(u)
}

async function remplirIdentite(u: Utilisateur, email = 'awa@exemple.ci') {
  await u.type(await screen.findByLabelText('Nom et prénom'), 'Awa Koné')
  await u.type(screen.getByLabelText('Téléphone'), '07 00 00 00 00')
  await u.type(screen.getByLabelText('Adresse e-mail'), email)
  await u.type(screen.getByLabelText('Mot de passe', { exact: true }), 'Lagune2026')
  await u.type(screen.getByLabelText('Confirmez le mot de passe'), 'Lagune2026')
  await continuer(u)
}

async function taperCode(u: Utilisateur, code: string) {
  for (const chiffre of code) await u.click(screen.getByRole('button', { name: chiffre }))
}

async function choisirCodeSecret(u: Utilisateur, code = '2580') {
  await screen.findByRole('heading', { name: 'Choisissez votre code secret' })
  await taperCode(u, code)
  await screen.findByRole('heading', { name: 'Confirmez votre code secret' })
  await taperCode(u, code)
}

let codesDemandes: unknown[]
let verifications: number

beforeEach(async () => {
  await fermerSession()
  codesDemandes = []
  verifications = 0
  serveur.use(
    http.post(url('/api/v1/auth/code'), async ({ request }) => {
      codesDemandes.push(await request.json())
      return HttpResponse.json({ detail: 'Code envoyé par e-mail' }, { status: 202 })
    }),
    http.post(url('/api/v1/auth/verifier'), () => {
      verifications += 1
      return HttpResponse.json({ inscription_requise: true, jeton_inscription: 'jeton-inscription' })
    }),
  )
})

function creationReussie(corps: unknown[], role = 'client') {
  return http.post(url('/api/v1/auth/creer-compte'), async ({ request }) => {
    corps.push(await request.json())
    return HttpResponse.json(
      { inscription_requise: false, jeton: 'jeton-nouveau', utilisateur: { ...UTILISATEUR, role } },
      { status: 201 },
    )
  })
}

// Des parcours complets, saisis touche par touche : plus longs qu'un test ordinaire.
describe('FormulaireInscription', { timeout: 60_000 }, () => {
  it('inscrit un particulier qui cherche des prestataires, puis l’accueille', async () => {
    const corps: unknown[] = []
    serveur.use(creationReussie(corps))
    const { onConnecte, utilisateur: u } = afficher((surConnexion) => (
      <FormulaireInscription onConnecte={surConnexion} />
    ))

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Étape 1 sur 6')
    await choisirProfil(u, /Particulier/, ['Trouver des prestataires'])
    await remplirIdentite(u)
    expect(await screen.findByRole('heading', { name: 'Où êtes-vous ?' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Nom de l’entreprise')).not.toBeInTheDocument()
    await u.selectOptions(screen.getByLabelText('Ville ou commune'), 'cocody')
    await u.type(screen.getByLabelText('Quartier ou repère'), 'Riviera 2')
    await continuer(u)
    await choisirCodeSecret(u)

    expect(await screen.findByRole('heading', { name: 'Confirmez votre e-mail' })).toBeInTheDocument()
    expect(codesDemandes).toEqual([{ email: 'awa@exemple.ci' }])
    await u.type(screen.getByLabelText('Code reçu'), '123456')
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(await screen.findByRole('heading', { name: 'Bienvenue, Awa !' })).toBeInTheDocument()
    expect(corps).toEqual([
      {
        jeton_inscription: 'jeton-inscription',
        type_compte: 'particulier',
        nom: 'Awa Koné',
        telephone: '+2250700000000',
        mot_de_passe: 'Lagune2026',
        code_secret: '2580',
        client: true,
        prestataire: false,
        commune: 'cocody',
        adresse: 'Riviera 2',
      },
    ])
    expect(jetonCourant()).toBe('jeton-nouveau')
    expect(onConnecte).not.toHaveBeenCalled()

    await u.click(screen.getByRole('button', { name: 'Accéder à mon espace' }))
    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledWith('jeton-nouveau'))
  })

  it('inscrit une entreprise prestataire (pré-cochée), avec services, communes et référence', async () => {
    const corps: unknown[] = []
    serveur.use(creationReussie(corps, 'reparateur'))
    const { utilisateur: u } = afficher((surConnexion) => (
      <FormulaireInscription prestataire onConnecte={surConnexion} />
    ))

    await u.click(screen.getByRole('radio', { name: /Entreprise/ }))
    await continuer(u)
    expect(await screen.findByRole('checkbox', { name: /Proposer mes services/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByText('Vous pourrez activer l’autre plus tard, depuis votre compte.')).toBeInTheDocument()
    await continuer(u)
    await remplirIdentite(u)

    // Prestataire seul : ni quartier ni nom d'entreprise, seulement la commune.
    expect(await screen.findByRole('heading', { name: 'Où êtes-vous basé ?' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Nom de l’entreprise')).not.toBeInTheDocument()
    await u.selectOptions(screen.getByLabelText('Ville ou commune'), 'yopougon')
    await continuer(u)

    await screen.findByRole('heading', { name: 'Quels services proposez-vous ?' })
    expect(screen.getByRole('checkbox', { name: 'Yopougon' })).toBeChecked()
    await continuer(u)
    expect(await screen.findByText('Choisissez au moins un service')).toBeInTheDocument()
    await u.click(screen.getByRole('checkbox', { name: 'Climatisation' }))
    await u.selectOptions(screen.getByLabelText('Ajouter une ville de l’intérieur'), 'bouake')
    expect(screen.getByRole('checkbox', { name: 'Bouaké' })).toBeChecked()
    await continuer(u)

    await screen.findByRole('heading', { name: 'Paiement et confiance' })
    await u.type(screen.getByLabelText('Son nom'), 'Konan Didier')
    await continuer(u)
    expect(await screen.findByText('Indiquez aussi son téléphone')).toBeInTheDocument()
    await u.type(screen.getByLabelText('Son téléphone'), '07 00 00 00 00')
    await continuer(u)
    expect(await screen.findByText('La référence doit être une autre personne que vous')).toBeInTheDocument()
    await u.clear(screen.getByLabelText('Son téléphone'))
    await u.type(screen.getByLabelText('Son téléphone'), '05 99 88 77 66')
    await continuer(u)

    await choisirCodeSecret(u, '1357')
    await u.type(await screen.findByLabelText('Code reçu'), '123456')
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(await screen.findByText('Prestataire en attente de validation')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compléter mon dossier' })).toBeInTheDocument()
    expect(corps).toEqual([
      {
        jeton_inscription: 'jeton-inscription',
        type_compte: 'entreprise',
        nom: 'Awa Koné',
        telephone: '+2250700000000',
        mot_de_passe: 'Lagune2026',
        code_secret: '1357',
        client: false,
        prestataire: true,
        commune: 'yopougon',
        metiers: ['climatisation'],
        communes: ['yopougon', 'bouake'],
        reference_nom: 'Konan Didier',
        reference_telephone: '+2250599887766',
      },
    ])
  })

  it('exige au moins un choix et garde la saisie au retour', async () => {
    const { utilisateur: u } = afficher((surConnexion) => <FormulaireInscription onConnecte={surConnexion} />)
    await continuer(u)
    expect(await screen.findByText('Choisissez Particulier ou Entreprise')).toBeInTheDocument()
    await choisirProfil(u, /Particulier/, [])
    expect(await screen.findByText('Choisissez au moins une option')).toBeInTheDocument()
    await u.click(screen.getByRole('checkbox', { name: /Trouver des prestataires/ }))
    await continuer(u)
    await u.type(await screen.findByLabelText('Nom et prénom'), 'Awa Koné')
    await u.click(screen.getByRole('button', { name: 'Étape précédente' }))
    await u.click(await screen.findByRole('button', { name: 'Continuer' }))
    expect(await screen.findByLabelText('Nom et prénom')).toHaveValue('Awa Koné')
  })

  it('refuse un code secret trop simple ou mal confirmé', async () => {
    const { utilisateur: u } = afficher((surConnexion) => <FormulaireInscription onConnecte={surConnexion} />)
    await choisirProfil(u, /Particulier/, ['Trouver des prestataires'])
    await remplirIdentite(u)
    await u.selectOptions(await screen.findByLabelText('Ville ou commune'), 'cocody')
    await u.type(screen.getByLabelText('Quartier ou repère'), 'Riviera 2')
    await continuer(u)

    await screen.findByRole('heading', { name: 'Choisissez votre code secret' })
    await taperCode(u, '1234')
    expect(await screen.findByRole('alert')).toHaveTextContent('trop facile à deviner')
    await taperCode(u, '2580')
    await screen.findByRole('heading', { name: 'Confirmez votre code secret' })
    await taperCode(u, '2581')
    expect(await screen.findByRole('alert')).toHaveTextContent('Les deux codes ne correspondent pas')
    expect(screen.getByRole('heading', { name: 'Choisissez votre code secret' })).toBeInTheDocument()
    expect(codesDemandes).toEqual([])
  })

  it('connecte directement une adresse qui a déjà un compte', async () => {
    serveur.use(
      http.post(url('/api/v1/auth/verifier'), () =>
        HttpResponse.json({ inscription_requise: false, jeton: 'jeton-awa', utilisateur: UTILISATEUR }),
      ),
    )
    const { onConnecte, utilisateur: u } = afficher((surConnexion) => (
      <FormulaireInscription onConnecte={surConnexion} />
    ))
    await choisirProfil(u, /Particulier/, ['Trouver des prestataires'])
    await remplirIdentite(u)
    await u.selectOptions(await screen.findByLabelText('Ville ou commune'), 'cocody')
    await u.type(screen.getByLabelText('Quartier ou repère'), 'Riviera 2')
    await continuer(u)
    await choisirCodeSecret(u)
    await u.type(await screen.findByLabelText('Code reçu'), '123456')
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }))
    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledWith('jeton-awa'))
  })

  it('après un refus du back, ramène à l’étape en cause et recrée le compte sans nouveau code', async () => {
    const corps: unknown[] = []
    let refus = true
    serveur.use(
      http.post(url('/api/v1/auth/creer-compte'), async ({ request }) => {
        corps.push(await request.json())
        if (refus) {
          refus = false
          return HttpResponse.json({ detail: 'Numéro déjà utilisé', code: 'donnees_invalides_bidon' }, { status: 422 })
        }
        return HttpResponse.json(
          { inscription_requise: false, jeton: 'jeton-nouveau', utilisateur: UTILISATEUR },
          { status: 201 },
        )
      }),
    )
    const { utilisateur: u } = afficher((surConnexion) => <FormulaireInscription onConnecte={surConnexion} />)
    await choisirProfil(u, /Particulier/, ['Trouver des prestataires'])
    await remplirIdentite(u)
    await u.selectOptions(await screen.findByLabelText('Ville ou commune'), 'cocody')
    await u.type(screen.getByLabelText('Quartier ou repère'), 'Riviera 2')
    await continuer(u)
    await choisirCodeSecret(u)
    await u.type(await screen.findByLabelText('Code reçu'), '123456')
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Numéro déjà utilisé')

    // Un refus qui vise un champ : on y retourne, on corrige, on revient sans nouveau code.
    serveur.use(
      http.post(url('/api/v1/auth/creer-compte'), async ({ request }) => {
        corps.push(await request.json())
        if (corps.length === 2) {
          return HttpResponse.json(
            { detail: [{ loc: ['body', 'telephone'], msg: 'Numéro de mobile ivoirien attendu', type: 'value_error' }] },
            { status: 422 },
          )
        }
        return HttpResponse.json(
          { inscription_requise: false, jeton: 'jeton-nouveau', utilisateur: UTILISATEUR },
          { status: 201 },
        )
      }),
    )
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }))
    await u.click(await screen.findByRole('button', { name: 'Corriger mes informations' }))
    const telephone = await screen.findByLabelText('Téléphone')
    expect(telephone).toHaveValue('07 00 00 00 00')
    await u.clear(telephone)
    await u.type(telephone, '05 44 33 22 11')
    await continuer(u)
    await continuer(u)
    await choisirCodeSecret(u)
    expect(await screen.findByRole('heading', { name: 'Tout est prêt' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(await screen.findByRole('heading', { name: 'Bienvenue, Awa !' })).toBeInTheDocument()
    expect(verifications).toBe(1)
    expect(codesDemandes).toHaveLength(1)
    expect(corps).toHaveLength(3)
    expect(corps[2]).toMatchObject({ telephone: '+2250544332211', jeton_inscription: 'jeton-inscription' })
  })
})
