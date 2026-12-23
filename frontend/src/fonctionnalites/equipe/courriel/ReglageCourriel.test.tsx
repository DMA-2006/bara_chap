import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { ReglageCourriel as Reglage } from '@/api/reglage-courriel'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { ReglageCourriel } from './ReglageCourriel'

const AUCUN: Reglage = { source: 'aucune' }

const GMAIL: Reglage = {
  source: 'administration',
  fournisseur: 'gmail',
  utilisateur: 'barachap.ci@gmail.com',
  expediteur_nom: 'BARA’CHAP',
  expediteur_adresse: 'barachap.ci@gmail.com',
  hote: 'smtp.gmail.com',
  port: 587,
  securite: 'starttls',
  modifie_le: '2026-12-10T10:00:00Z',
}

function brancher(reglage: Reglage, reponsePut?: () => Response) {
  const envois: unknown[] = []
  serveur.use(
    http.get(url('/api/v1/admin/courriel'), () => HttpResponse.json(reglage)),
    http.get(url('/api/v1/moi'), () => HttpResponse.json({ utilisateur: { email: 'admin@barachap.ci' } })),
    http.put(url('/api/v1/admin/courriel'), async ({ request }) => {
      envois.push(await request.json())
      return reponsePut ? reponsePut() : HttpResponse.json(GMAIL)
    }),
  )
  return envois
}

describe('ReglageCourriel', () => {
  it('signale qu’aucun compte n’envoie les e-mails', async () => {
    brancher(AUCUN)
    await afficherAvecRouteur(<ReglageCourriel />)
    expect(await screen.findByText(/Aucun compte d’envoi/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /e-mail de test/ })).not.toBeInTheDocument()
  })

  it('enregistre un compte Gmail et propose ensuite un essai', async () => {
    const envois = brancher(AUCUN)
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<ReglageCourriel />)

    await utilisateur.type(await screen.findByLabelText('Adresse Gmail'), 'barachap.ci@gmail.com')
    await utilisateur.type(screen.getByLabelText('Mot de passe d’application', { exact: true }), 'abcd efgh ijkl mnop')
    await utilisateur.click(screen.getByRole('button', { name: 'Vérifier et enregistrer' }))

    expect(await screen.findByText('Connexion vérifiée et réglage enregistré.')).toBeInTheDocument()
    expect(envois).toEqual([
      {
        fournisseur: 'gmail',
        utilisateur: 'barachap.ci@gmail.com',
        mot_de_passe: 'abcd efgh ijkl mnop',
        expediteur_nom: 'BARA’CHAP',
      },
    ])
    expect(screen.getByText('barachap.ci@gmail.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /e-mail de test/ })).toBeInTheDocument()
  })

  it('exige le serveur et le port pour un autre fournisseur', async () => {
    const envois = brancher(AUCUN)
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<ReglageCourriel />)

    await utilisateur.click(await screen.findByRole('radio', { name: /Autre serveur/ }))
    await utilisateur.clear(screen.getByLabelText('Port'))
    await utilisateur.click(screen.getByRole('button', { name: 'Vérifier et enregistrer' }))

    expect(await screen.findByText('Le serveur est obligatoire')).toBeInTheDocument()
    expect(screen.getByText('Port entre 1 et 65535')).toBeInTheDocument()
    expect(envois).toEqual([])
  })

  it('affiche le refus du serveur de messagerie', async () => {
    brancher(AUCUN, () =>
      HttpResponse.json({ code: 'identifiants_refuses', detail: 'Gmail refuse ces identifiants.' }, { status: 400 }),
    )
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<ReglageCourriel />)

    await utilisateur.type(await screen.findByLabelText('Adresse Gmail'), 'barachap.ci@gmail.com')
    await utilisateur.type(screen.getByLabelText('Mot de passe d’application', { exact: true }), 'faux')
    await utilisateur.click(screen.getByRole('button', { name: 'Vérifier et enregistrer' }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('garde le mot de passe enregistré si on le laisse vide', async () => {
    const envois = brancher(GMAIL)
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<ReglageCourriel />)

    expect(await screen.findByText('Laissez vide pour garder celui déjà enregistré.')).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Vérifier et enregistrer' }))

    await screen.findByText('Connexion vérifiée et réglage enregistré.')
    expect(envois).toEqual([expect.objectContaining({ mot_de_passe: '' })])
  })
})
