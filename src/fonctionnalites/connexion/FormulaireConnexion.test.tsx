import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fermerSession, jetonCourant } from '@/lib/session'
import { serveur, url } from '@/test/serveur'

import { FormulaireConnexion } from './FormulaireConnexion'

const UTILISATEUR = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'awa@exemple.ci',
  telephone: '+2250700000000',
  nom: 'Awa Koné',
  role: 'client',
  actif: true,
  cree_le: '2026-12-01T08:00:00Z',
}

function afficher() {
  const onConnecte = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <FormulaireConnexion onConnecte={onConnecte} />
    </QueryClientProvider>,
  )
  return { onConnecte, utilisateur: userEvent.setup() }
}

async function demanderCode(utilisateur: ReturnType<typeof userEvent.setup>) {
  await utilisateur.type(screen.getByLabelText('Adresse e-mail'), ' Awa@Exemple.CI ')
  await utilisateur.click(screen.getByRole('button', { name: 'Recevoir un code' }))
}

beforeEach(async () => {
  await fermerSession()
  serveur.use(
    http.post(url('/api/v1/auth/code'), () => HttpResponse.json({ detail: 'Code envoyé par e-mail' }, { status: 202 })),
  )
})

describe('FormulaireConnexion', () => {
  it('connecte un compte existant et garde son jeton', async () => {
    let corpsVerification: unknown
    serveur.use(
      http.post(url('/api/v1/auth/verifier'), async ({ request }) => {
        corpsVerification = await request.json()
        return HttpResponse.json({ inscription_requise: false, jeton: 'jeton-awa', utilisateur: UTILISATEUR })
      }),
    )
    const { onConnecte, utilisateur } = afficher()

    await demanderCode(utilisateur)
    await utilisateur.type(await screen.findByLabelText('Code reçu'), '123456')
    await utilisateur.click(screen.getByRole('button', { name: 'Se connecter' }))

    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledOnce())
    expect(corpsVerification).toEqual({ email: 'awa@exemple.ci', code: '123456' })
    expect(jetonCourant()).toBe('jeton-awa')
  })

  it('affiche le refus du back sans connecter', async () => {
    serveur.use(
      http.post(url('/api/v1/auth/verifier'), () =>
        HttpResponse.json({ detail: 'Code invalide ou expiré', code: 'code_invalide' }, { status: 400 }),
      ),
    )
    const { onConnecte, utilisateur } = afficher()

    await demanderCode(utilisateur)
    await utilisateur.type(await screen.findByLabelText('Code reçu'), '000000')
    await utilisateur.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Code invalide ou expiré')
    expect(onConnecte).not.toHaveBeenCalled()
    expect(jetonCourant()).toBeNull()
  })

  it('refuse un code mal formé sans appeler le back', async () => {
    const { utilisateur } = afficher()

    await demanderCode(utilisateur)
    await utilisateur.type(await screen.findByLabelText('Code reçu'), '12a')
    await utilisateur.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByText('Le code a 6 chiffres')).toBeInTheDocument()
  })

  it("ouvre l'inscription pour une adresse nouvelle, puis crée le compte", async () => {
    let corpsInscription: unknown
    serveur.use(
      http.post(url('/api/v1/auth/verifier'), () =>
        HttpResponse.json({ inscription_requise: true, jeton_inscription: 'jeton-inscription' }),
      ),
      http.post(url('/api/v1/auth/inscription'), async ({ request }) => {
        corpsInscription = await request.json()
        return HttpResponse.json(
          { inscription_requise: false, jeton: 'jeton-nouveau', utilisateur: UTILISATEUR },
          { status: 201 },
        )
      }),
    )
    const { onConnecte, utilisateur } = afficher()

    await demanderCode(utilisateur)
    await utilisateur.type(await screen.findByLabelText('Code reçu'), '123456')
    await utilisateur.click(screen.getByRole('button', { name: 'Se connecter' }))

    await utilisateur.type(await screen.findByLabelText('Votre nom'), 'Awa Koné')
    await utilisateur.type(screen.getByLabelText('Téléphone'), '07 00 00 00 00')
    await utilisateur.type(screen.getByLabelText('Entreprise'), 'Maquis Chez Awa')
    await utilisateur.selectOptions(screen.getByLabelText('Commune'), 'cocody')
    await utilisateur.type(screen.getByLabelText('Adresse'), 'Riviera 2, rue des Jardins')
    await utilisateur.type(screen.getByLabelText('Contact de facturation'), 'Comptabilité')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledOnce())
    expect(corpsInscription).toEqual({
      jeton_inscription: 'jeton-inscription',
      nom: 'Awa Koné',
      telephone: '07 00 00 00 00',
      entreprise: {
        nom: 'Maquis Chez Awa',
        commune: 'cocody',
        adresse: 'Riviera 2, rue des Jardins',
        contact_facturation: 'Comptabilité',
      },
    })
    expect(jetonCourant()).toBe('jeton-nouveau')
  })

  it('inscrit un réparateur, payé par défaut sur son téléphone', async () => {
    let corpsInscription: unknown
    serveur.use(
      http.post(url('/api/v1/auth/verifier'), () =>
        HttpResponse.json({ inscription_requise: true, jeton_inscription: 'jeton-inscription' }),
      ),
      http.post(url('/api/v1/auth/inscription-reparateur'), async ({ request }) => {
        corpsInscription = await request.json()
        return HttpResponse.json(
          { inscription_requise: false, jeton: 'jeton-yao', utilisateur: { ...UTILISATEUR, role: 'reparateur' } },
          { status: 201 },
        )
      }),
    )
    const { onConnecte, utilisateur } = afficher()

    await demanderCode(utilisateur)
    await utilisateur.type(await screen.findByLabelText('Code reçu'), '123456')
    await utilisateur.click(screen.getByRole('button', { name: 'Se connecter' }))
    await utilisateur.click(await screen.findByRole('radio', { name: 'Un réparateur' }))

    await utilisateur.type(screen.getByLabelText('Votre nom'), 'Yao Kouassi')
    await utilisateur.type(screen.getByLabelText('Téléphone'), '07 11 22 33 44')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte réparateur' }))
    expect(await screen.findByText('Choisissez au moins un métier')).toBeInTheDocument()

    await utilisateur.click(screen.getByRole('checkbox', { name: 'Plomberie' }))
    await utilisateur.click(screen.getByRole('checkbox', { name: 'Cocody' }))
    await utilisateur.click(screen.getByRole('checkbox', { name: 'Bingerville' }))
    await utilisateur.type(screen.getByLabelText('Son nom'), 'Konan Didier')
    await utilisateur.type(screen.getByLabelText('Son téléphone'), '07 11 22 33 44')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte réparateur' }))
    expect(await screen.findByText('La référence doit être une autre personne que vous')).toBeInTheDocument()

    await utilisateur.clear(screen.getByLabelText('Son téléphone'))
    await utilisateur.type(screen.getByLabelText('Son téléphone'), '05 99 88 77 66')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte réparateur' }))

    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledOnce())
    expect(corpsInscription).toEqual({
      jeton_inscription: 'jeton-inscription',
      nom: 'Yao Kouassi',
      telephone: '07 11 22 33 44',
      metiers: ['plomberie'],
      communes: ['cocody', 'bingerville'],
      numero_paiement: '07 11 22 33 44',
      reference_nom: 'Konan Didier',
      reference_telephone: '05 99 88 77 66',
    })
  })
})
