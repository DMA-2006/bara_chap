import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeAll, describe, expect, it } from 'vitest'

import type { Statut } from '@/api/demandes'
import type { InterventionClient, RetourClient } from '@/api/travaux-client'
import { serveur, url } from '@/test/serveur'

import { SectionTravaux } from './SectionTravaux'

const PHOTO = { id: 'ph1', type: 'photo', type_mime: 'image/jpeg', taille: 3 } as const

const TERMINEE: InterventionClient = {
  id: 'i1',
  demande_id: 'd1',
  etat: 'preuves_envoyees',
  creneau_debut: '2026-12-10T09:00:00Z',
  creneau_fin: '2026-12-10T11:00:00Z',
  debut_le: '2026-12-10T09:05:00Z',
  fin_le: '2026-12-10T10:40:00Z',
  validee_le: null,
  fin_garantie_le: null,
  reparateur_nom: 'Yao Plomberie',
  a_une_photo: false,
  mode_validation: null,
  validation_auto_le: '2026-12-12T10:40:00Z',
  photos_avant: [],
  photos_apres: [PHOTO],
}

const VALIDEE: InterventionClient = {
  ...TERMINEE,
  etat: 'validee',
  validee_le: '2026-12-10T12:00:00Z',
  mode_validation: 'client',
  validation_auto_le: null,
  fin_garantie_le: '2099-01-10T12:00:00Z',
  photos_apres: [],
}

beforeAll(() => {
  // jsdom ne fabrique pas d'adresse pour un Blob.
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => undefined
})

function brancher(intervention: InterventionClient, retours: RetourClient[] = []) {
  const corps: { chemin: string; corps: unknown }[] = []
  const noter =
    (chemin: string) =>
    async ({ request }: { request: Request }) => {
      const texte = await request.text()
      corps.push({ chemin, corps: texte ? JSON.parse(texte) : null })
    }
  serveur.use(
    http.get(url('/api/v1/demandes/d1/intervention'), () => HttpResponse.json(intervention)),
    http.get(url('/api/v1/pieces-jointes/ph1/contenu'), () => new HttpResponse(new Blob(['jpg']))),
    http.get(url('/api/v1/demandes/d1/garantie'), () => HttpResponse.json(retours)),
    http.post(url('/api/v1/demandes/d1/valider'), async (requete) => {
      await noter('valider')(requete)
      return HttpResponse.json({ ...intervention, validee_le: '2026-12-10T12:00:00Z' })
    }),
    http.post(url('/api/v1/demandes/d1/litige'), async (requete) => {
      await noter('litige')(requete)
      return HttpResponse.json({})
    }),
    http.post(url('/api/v1/demandes/d1/garantie'), async (requete) => {
      await noter('garantie')(requete)
      retours = [
        {
          id: 'g1',
          statut: 'signale',
          description: 'La fuite est revenue',
          signale_le: '2026-12-15T08:00:00Z',
          creneau_debut: null,
          creneau_fin: null,
          cloture_le: null,
          motif_refus: null,
        },
      ]
      return HttpResponse.json(retours[0], { status: 201 })
    }),
  )
  return corps
}

function afficher(statut: Statut) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SectionTravaux demandeId="d1" statut={statut} />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('SectionTravaux', () => {
  it('montre les preuves et l’échéance, puis valide après confirmation', async () => {
    const corps = brancher(TERMINEE)
    const utilisateur = afficher('PREUVES_ENVOYEES')

    expect(await screen.findByText('Le travail est-il bien fait ?')).toBeInTheDocument()
    expect(screen.getByText(/Sans réponse de votre part avant le/)).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Agrandir la photo' })).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Valider les travaux' }))
    expect(screen.getByText(/La garantie commence et le réparateur est payé/)).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Je valide les travaux' }))

    await expect.poll(() => corps).toEqual([{ chemin: 'valider', corps: null }])
  })

  it('signale un problème avec un motif obligatoire', async () => {
    const corps = brancher(TERMINEE)
    const utilisateur = afficher('PREUVES_ENVOYEES')

    await utilisateur.click(await screen.findByRole('button', { name: 'Signaler un problème' }))
    const bouton = screen.getByRole('button', { name: 'Signaler le problème' })
    expect(bouton).toBeDisabled()
    await utilisateur.type(screen.getByLabelText('Quel est le problème ?'), 'Ça fuit encore')
    await utilisateur.click(bouton)

    await expect.poll(() => corps).toEqual([{ chemin: 'litige', corps: { motif: 'Ça fuit encore' } }])
  })

  it('après validation : la garantie, et une panne revenue se signale', async () => {
    const corps = brancher(VALIDEE)
    const utilisateur = afficher('VALIDEE')

    expect(await screen.findByText(/Travaux validés le .* par vous\./)).toBeInTheDocument()
    expect(screen.getByText(/Garantie jusqu’au/)).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'La panne est revenue' }))
    await utilisateur.type(screen.getByLabelText('Qu’est-ce qui ne va plus ?'), 'La fuite est revenue')
    await utilisateur.click(screen.getByRole('button', { name: 'Signaler la panne' }))

    expect(await screen.findByText('Signalée, BARA’CHAP organise le retour')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'La panne est revenue' })).not.toBeInTheDocument()
    expect(corps).toEqual([{ chemin: 'garantie', corps: { description: 'La fuite est revenue' } }])
  })
})
