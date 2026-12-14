import { screen } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fermerSession, jetonCourant } from '@/lib/session'
import { serveur, url } from '@/test/serveur'

import { FormulaireInscription, type Profil } from './FormulaireInscription'
import { afficher, UTILISATEUR } from './test-acces'

function Inscription({ onConnecte }: { onConnecte: (jeton: string) => Promise<void> }) {
  const [profil, setProfil] = useState<Profil>('client')
  return <FormulaireInscription profil={profil} onProfil={setProfil} onConnecte={onConnecte} />
}

async function verifierAdresse(utilisateur: ReturnType<typeof userEvent.setup>) {
  await utilisateur.type(screen.getByLabelText('Adresse e-mail'), 'awa@exemple.ci')
  await utilisateur.click(screen.getByRole('button', { name: 'Continuer' }))
  await utilisateur.type(await screen.findByLabelText('Code reçu'), '123456')
  await utilisateur.click(screen.getByRole('button', { name: 'Vérifier' }))
}

beforeEach(async () => {
  await fermerSession()
  serveur.use(
    http.post(url('/api/v1/auth/code'), () => HttpResponse.json({ detail: 'Code envoyé par e-mail' }, { status: 202 })),
    http.post(url('/api/v1/auth/verifier'), () =>
      HttpResponse.json({ inscription_requise: true, jeton_inscription: 'jeton-inscription' }),
    ),
  )
})

describe('FormulaireInscription', () => {
  it('vérifie l’adresse, puis crée le compte entreprise avec son mot de passe', async () => {
    let corps: unknown
    serveur.use(
      http.post(url('/api/v1/auth/inscription'), async ({ request }) => {
        corps = await request.json()
        return HttpResponse.json(
          { inscription_requise: false, jeton: 'jeton-nouveau', utilisateur: UTILISATEUR },
          { status: 201 },
        )
      }),
    )
    const { onConnecte, utilisateur } = afficher((surConnexion) => <Inscription onConnecte={surConnexion} />)

    await verifierAdresse(utilisateur)
    await utilisateur.type(await screen.findByLabelText('Nom et prénom'), 'Awa Koné')
    await utilisateur.type(screen.getByLabelText('Téléphone'), '07 00 00 00 00')
    await utilisateur.type(screen.getByLabelText('Mot de passe'), 'Lagune2026')
    await utilisateur.type(screen.getByLabelText('Confirmez le mot de passe'), 'Lagune2027')
    await utilisateur.type(screen.getByLabelText('Nom de l’entreprise'), 'Maquis Chez Awa')
    await utilisateur.selectOptions(screen.getByLabelText('Commune'), 'cocody')
    await utilisateur.type(screen.getByLabelText('Adresse'), 'Riviera 2, rue des Jardins')
    await utilisateur.type(screen.getByLabelText('Contact de facturation'), 'Comptabilité')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte' }))
    expect(await screen.findByText('Les deux mots de passe ne sont pas identiques')).toBeInTheDocument()

    await utilisateur.clear(screen.getByLabelText('Confirmez le mot de passe'))
    await utilisateur.type(screen.getByLabelText('Confirmez le mot de passe'), 'Lagune2026')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledOnce())
    expect(corps).toEqual({
      jeton_inscription: 'jeton-inscription',
      nom: 'Awa Koné',
      telephone: '07 00 00 00 00',
      mot_de_passe: 'Lagune2026',
      entreprise: {
        nom: 'Maquis Chez Awa',
        commune: 'cocody',
        adresse: 'Riviera 2, rue des Jardins',
        contact_facturation: 'Comptabilité',
      },
    })
    expect(jetonCourant()).toBe('jeton-nouveau')
  })

  it('refuse un mot de passe trop faible', async () => {
    const { utilisateur } = afficher((surConnexion) => <Inscription onConnecte={surConnexion} />)
    await verifierAdresse(utilisateur)
    await utilisateur.type(await screen.findByLabelText('Mot de passe'), 'motdepasse')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte' }))
    expect(await screen.findByText('Au moins une lettre et un chiffre')).toBeInTheDocument()
  })

  it('connecte directement une adresse qui a déjà un compte', async () => {
    serveur.use(
      http.post(url('/api/v1/auth/verifier'), () =>
        HttpResponse.json({ inscription_requise: false, jeton: 'jeton-awa', utilisateur: UTILISATEUR }),
      ),
    )
    const { onConnecte, utilisateur } = afficher((surConnexion) => <Inscription onConnecte={surConnexion} />)
    await verifierAdresse(utilisateur)
    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledWith('jeton-awa'))
  })

  it('inscrit un réparateur, payé par défaut sur son téléphone', async () => {
    let corps: unknown
    serveur.use(
      http.post(url('/api/v1/auth/inscription-reparateur'), async ({ request }) => {
        corps = await request.json()
        return HttpResponse.json(
          { inscription_requise: false, jeton: 'jeton-yao', utilisateur: { ...UTILISATEUR, role: 'reparateur' } },
          { status: 201 },
        )
      }),
    )
    const { onConnecte, utilisateur } = afficher((surConnexion) => <Inscription onConnecte={surConnexion} />)

    await utilisateur.click(screen.getByRole('radio', { name: /Réparateur/ }))
    await verifierAdresse(utilisateur)
    await utilisateur.type(await screen.findByLabelText('Nom et prénom'), 'Yao Kouassi')
    await utilisateur.type(screen.getByLabelText('Téléphone'), '07 11 22 33 44')
    await utilisateur.type(screen.getByLabelText('Mot de passe'), 'Chantier2026')
    await utilisateur.type(screen.getByLabelText('Confirmez le mot de passe'), 'Chantier2026')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte réparateur' }))
    expect(await screen.findByText('Choisissez au moins un métier')).toBeInTheDocument()

    await utilisateur.click(screen.getByRole('checkbox', { name: 'Plomberie' }))
    await utilisateur.click(screen.getByRole('checkbox', { name: 'Cocody' }))
    await utilisateur.type(screen.getByLabelText('Son nom'), 'Konan Didier')
    await utilisateur.type(screen.getByLabelText('Son téléphone'), '05 99 88 77 66')
    await utilisateur.click(screen.getByRole('button', { name: 'Créer mon compte réparateur' }))

    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledOnce())
    expect(corps).toEqual({
      jeton_inscription: 'jeton-inscription',
      nom: 'Yao Kouassi',
      telephone: '07 11 22 33 44',
      mot_de_passe: 'Chantier2026',
      metiers: ['plomberie'],
      communes: ['cocody'],
      numero_paiement: '07 11 22 33 44',
      reference_nom: 'Konan Didier',
      reference_telephone: '05 99 88 77 66',
    })
  })
})
