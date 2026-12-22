import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fermerSession, jetonCourant } from '@/lib/session'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { FormulaireConnexion } from './FormulaireConnexion'
import { FormulaireInscription } from './FormulaireInscription'
import { garderInscriptionGoogle, type IdentiteGoogle, lireInscriptionGoogle } from './google'
import { afficher, UTILISATEUR } from './test-acces'

/** Imite Google Identity Services : le bouton rendu renvoie aussitôt un jeton d'identité. */
let rappel: ((reponse: { credential?: string }) => void) | null = null
const fauxGoogle: IdentiteGoogle = {
  initialize: vi.fn((options) => {
    rappel = options.callback
  }),
  renderButton: vi.fn((parent: HTMLElement) => {
    const bouton = document.createElement('button')
    bouton.type = 'button'
    bouton.textContent = 'Continuer avec Google'
    bouton.onclick = () => rappel?.({ credential: 'jeton-google' })
    parent.replaceChildren(bouton)
  }),
}

let credentials: unknown[]

beforeEach(async () => {
  await fermerSession()
  garderInscriptionGoogle(null)
  credentials = []
  window.google = { accounts: { id: fauxGoogle } }
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '1234-essai.apps.googleusercontent.com')
})

afterEach(() => {
  vi.unstubAllEnvs()
  delete window.google
})

function reponseGoogle(corps: object, statut = 200) {
  return http.post(url('/api/v1/auth/google'), async ({ request }) => {
    credentials.push(await request.json())
    return HttpResponse.json(corps, { status: statut })
  })
}

describe('Continuer avec Google', () => {
  it('n’affiche rien sans VITE_GOOGLE_CLIENT_ID', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    afficher((surConnexion) => <FormulaireConnexion onConnecte={surConnexion} />)
    expect(screen.queryByRole('button', { name: 'Continuer avec Google' })).not.toBeInTheDocument()
    expect(screen.queryByRole('separator', { name: 'ou' })).not.toBeInTheDocument()
    expect(fauxGoogle.initialize).not.toHaveBeenCalled()
  })

  it('connecte un compte existant depuis la page Connexion', async () => {
    serveur.use(reponseGoogle({ inscription_requise: false, jeton: 'jeton-google-awa', utilisateur: UTILISATEUR }))
    const onConnecte = vi.fn(() => Promise.resolve())
    await afficherAvecRouteur(<FormulaireConnexion onConnecte={onConnecte} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Continuer avec Google' }))

    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledWith('jeton-google-awa'))
    expect(credentials).toEqual([{ credential: 'jeton-google' }])
    expect(screen.getByRole('separator', { name: 'ou' })).toBeInTheDocument()
    expect(fauxGoogle.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: '1234-essai.apps.googleusercontent.com', ux_mode: 'popup' }),
    )
  })

  it('affiche le refus du back', async () => {
    serveur.use(reponseGoogle({ detail: 'Ce compte est désactivé', code: 'compte_desactive' }, 403))
    const onConnecte = vi.fn(() => Promise.resolve())
    await afficherAvecRouteur(<FormulaireConnexion onConnecte={onConnecte} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Continuer avec Google' }))

    expect(await screen.findByText('Ce compte est désactivé')).toBeInTheDocument()
    expect(onConnecte).not.toHaveBeenCalled()
  })

  it('garde l’inscription à terminer quand l’adresse est nouvelle', async () => {
    serveur.use(
      reponseGoogle({
        inscription_requise: true,
        jeton_inscription: 'jeton-inscription-google',
        email: 'awa@gmail.com',
        nom: 'Awa Koné',
      }),
    )
    await afficherAvecRouteur(<FormulaireConnexion onConnecte={vi.fn(() => Promise.resolve())} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Continuer avec Google' }))

    await vi.waitFor(() =>
      expect(lireInscriptionGoogle()).toEqual({
        jeton: 'jeton-inscription-google',
        email: 'awa@gmail.com',
        nom: 'Awa Koné',
      }),
    )
  })

  it('termine l’inscription sans code e-mail, adresse et nom pré-remplis', { timeout: 60_000 }, async () => {
    const creations: unknown[] = []
    const codes: unknown[] = []
    serveur.use(
      reponseGoogle({
        inscription_requise: true,
        jeton_inscription: 'jeton-inscription-google',
        email: 'awa@gmail.com',
        nom: 'Awa Koné',
      }),
      http.post(url('/api/v1/auth/code'), async ({ request }) => {
        codes.push(await request.json())
        return HttpResponse.json({ detail: 'Code envoyé par e-mail' }, { status: 202 })
      }),
      http.post(url('/api/v1/auth/creer-compte'), async ({ request }) => {
        creations.push(await request.json())
        return HttpResponse.json(
          { inscription_requise: false, jeton: 'jeton-nouveau', utilisateur: UTILISATEUR },
          { status: 201 },
        )
      }),
    )
    const { utilisateur: u } = afficher((surConnexion) => <FormulaireInscription onConnecte={surConnexion} />)
    const continuer = () => u.click(screen.getByRole('button', { name: 'Continuer' }))

    await u.click(await screen.findByRole('button', { name: 'Continuer avec Google' }))
    expect(await screen.findByText(/Adresse confirmée avec Google/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continuer avec Google' })).not.toBeInTheDocument()

    await u.click(screen.getByRole('radio', { name: /Particulier/ }))
    await continuer()
    await u.click(await screen.findByRole('checkbox', { name: /Trouver des prestataires/ }))
    await continuer()
    expect(await screen.findByLabelText('Nom et prénom')).toHaveValue('Awa Koné')
    expect(screen.getByLabelText('Adresse e-mail')).toHaveValue('awa@gmail.com')
    await u.type(screen.getByLabelText('Téléphone'), '07 00 00 00 00')
    await u.type(screen.getByLabelText('Mot de passe', { exact: true }), 'Lagune2026')
    await u.type(screen.getByLabelText('Confirmez le mot de passe'), 'Lagune2026')
    await continuer()
    await u.selectOptions(await screen.findByLabelText('Ville ou commune'), 'cocody')
    await u.type(screen.getByLabelText('Quartier ou repère'), 'Riviera 2')
    await continuer()
    const taperCode = async () => {
      for (const chiffre of '2580') await u.click(screen.getByRole('button', { name: chiffre }))
    }
    await screen.findByRole('heading', { name: 'Choisissez votre code secret' })
    await taperCode()
    await screen.findByRole('heading', { name: 'Confirmez votre code secret' })
    await taperCode()

    expect(await screen.findByRole('heading', { name: 'Tout est prêt' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    expect(await screen.findByRole('heading', { name: 'Bienvenue, Awa !' })).toBeInTheDocument()
    expect(codes).toEqual([])
    expect(creations).toEqual([
      expect.objectContaining({ jeton_inscription: 'jeton-inscription-google', nom: 'Awa Koné' }),
    ])
    expect(jetonCourant()).toBe('jeton-nouveau')
  })

  it('reprend une inscription commencée sur la page Connexion', () => {
    garderInscriptionGoogle({ jeton: 'jeton-inscription-google', email: 'awa@gmail.com', nom: 'Awa Koné' })
    afficher((surConnexion) => <FormulaireInscription onConnecte={surConnexion} />)
    expect(screen.getByText(/Adresse confirmée avec Google/)).toBeInTheDocument()
    // Lue une seule fois.
    expect(lireInscriptionGoogle()).toBeNull()
  })
})
