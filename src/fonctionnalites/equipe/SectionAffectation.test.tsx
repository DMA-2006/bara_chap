import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { DemandeInterne, Intervention, PaiementInterne } from '@/api/equipe'
import type { Role } from '@/api/types'
import { serveur, url } from '@/test/serveur'

import { ACOMPTE, DEMANDE, DEVIS_ACCEPTE, intervention, OFFRE, REPARATEUR } from './donnees-test'
import { SectionAffectation } from './SectionAffectation'

function brancher({
  paiements = [ACOMPTE],
  photo = true,
  interventions = [],
}: { paiements?: PaiementInterne[]; photo?: boolean; interventions?: Intervention[] } = {}) {
  const corps: unknown[] = []
  serveur.use(
    http.get(url('/api/v1/demandes/d1/paiements'), () => HttpResponse.json(paiements)),
    http.get(url('/api/v1/demandes/d1/interventions'), () => HttpResponse.json(interventions)),
    http.get(url('/api/v1/reparateurs/r1'), () => HttpResponse.json({ ...REPARATEUR, a_une_photo: photo })),
    http.post(url('/api/v1/demandes/d1/affecter'), async ({ request }) => {
      const affectation = (await request.json()) as { creneau_debut: string; creneau_fin: string }
      corps.push(affectation)
      interventions = [intervention(affectation.creneau_debut, affectation.creneau_fin)]
      return HttpResponse.json({}, { status: 201 })
    }),
    http.post(url('/api/v1/demandes/d1/desaffecter'), async ({ request }) => {
      corps.push(await request.json())
      return HttpResponse.json({})
    }),
  )
  return corps
}

function afficher(demande: DemandeInterne, role: Role = 'operateur') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SectionAffectation demande={demande} offres={[OFFRE]} devis={[DEVIS_ACCEPTE]} role={role} />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('SectionAffectation', () => {
  it('affecte le réparateur retenu au créneau choisi', async () => {
    const corps = brancher()
    const utilisateur = afficher(DEMANDE)

    expect(await screen.findByText('Yao Plomberie : validé et actif')).toBeInTheDocument()
    expect(screen.getByText('Acompte encaissé')).toBeInTheDocument()
    await utilisateur.selectOptions(screen.getByLabelText('Durée prévue'), '4')
    await utilisateur.click(screen.getByRole('button', { name: /^Affecter Yao Plomberie/ }))

    expect(await screen.findByText('Changer le créneau')).toBeInTheDocument()
    const [affectation] = corps as { creneau_debut: string; creneau_fin: string; offre_id: null }[]
    expect(affectation!.creneau_debut).toMatch(/T09:00:00\.000Z$/)
    expect(affectation!.creneau_fin).toMatch(/T13:00:00\.000Z$/)
    expect(affectation!.offre_id).toBeNull()
  })

  it('montre ce qui bloque : acompte, lieu, photo', async () => {
    brancher({ paiements: [], photo: false })
    afficher({ ...DEMANDE, adresse: null })

    expect(await screen.findByText('Un administrateur doit ajouter la photo du réparateur.')).toBeInTheDocument()
    expect(screen.getByText('Photo du réparateur manquante')).toBeInTheDocument()
    expect(screen.getByText(/Acompte pas encore encaissé/)).toBeInTheDocument()
    expect(screen.getByText(/doit indiquer le lieu/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Affecter Yao Plomberie/ })).toBeDisabled()
  })

  it('retire le réparateur avec un motif', async () => {
    const corps = brancher({ interventions: [intervention('2026-12-20T09:00:00Z', '2026-12-20T11:00:00Z')] })
    const utilisateur = afficher({ ...DEMANDE, statut: 'AFFECTEE' })

    await utilisateur.click(await screen.findByRole('button', { name: 'Remplacer le réparateur' }))
    const bouton = screen.getByRole('button', { name: 'Retirer le réparateur' })
    expect(bouton).toBeDisabled()
    await utilisateur.type(screen.getByLabelText('Motif (désistement, absence…)'), 'Malade')
    await utilisateur.click(bouton)

    await expect.poll(() => corps).toEqual([{ motif: 'Malade' }])
  })
})
