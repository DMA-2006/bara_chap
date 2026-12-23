import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { PaiementInterne } from '@/api/equipe'
import type { Role } from '@/api/types'
import { serveur, url } from '@/test/serveur'

import { DEVIS_ACCEPTE } from './donnees-test'
import { SectionPaiements } from './SectionPaiements'

function afficher(role: Role) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SectionPaiements demandeId="d1" statut="DEVIS_ENVOYE" devis={[DEVIS_ACCEPTE]} role={role} />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('SectionPaiements', () => {
  it('l’administrateur enregistre l’acompte reçu', async () => {
    let paiements: PaiementInterne[] = []
    const corps: unknown[] = []
    serveur.use(
      http.get(url('/api/v1/demandes/d1/paiements'), () => HttpResponse.json(paiements)),
      http.post(url('/api/v1/demandes/d1/paiements'), async ({ request }) => {
        const saisie = (await request.json()) as PaiementInterne
        corps.push(saisie)
        paiements = [
          {
            ...saisie,
            id: 'p1',
            cree_le: '2026-12-10T17:00:00Z',
            sens: 'entrant',
            statut: 'confirme',
            reparateur_id: null,
            justificatif_id: null,
            enregistre_par: 'admin',
            annule_le: null,
            annule_par: null,
            annulation_motif: null,
          },
        ]
        return HttpResponse.json(paiements[0], { status: 201 })
      }),
    )
    const utilisateur = afficher('admin')

    expect(await screen.findByText(/Reste 18\s800\sF\sCFA à encaisser/)).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer un versement du client' }))
    expect(screen.getByLabelText(/Montant reçu/)).toHaveValue('18800')
    await utilisateur.type(screen.getByLabelText('Référence de la transaction'), 'WAVE-123')
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer le versement' }))

    expect(await screen.findByText('Acompte encaissé.')).toBeInTheDocument()
    expect(corps).toEqual([
      { objet: 'acompte', montant: 18_800, moyen: 'wave', reference_externe: 'WAVE-123', frais: 0 },
    ])
  })

  it('un opérateur voit ce qui manque sans pouvoir saisir', async () => {
    serveur.use(http.get(url('/api/v1/demandes/d1/paiements'), () => HttpResponse.json([])))
    afficher('operateur')

    expect(await screen.findByText(/Reste 18\s800\sF\sCFA/)).toBeInTheDocument()
    expect(screen.getByText('Seul un administrateur enregistre les paiements reçus.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enregistrer un versement du client' })).not.toBeInTheDocument()
  })
})
