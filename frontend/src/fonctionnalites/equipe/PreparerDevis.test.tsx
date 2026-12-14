import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import type { Offre, Simulation } from '@/api/equipe'
import type { Role } from '@/api/types'
import { serveur, url } from '@/test/serveur'

import { PreparerDevis } from './PreparerDevis'

const OFFRE: Offre = {
  id: 'o1',
  demande_id: 'd1',
  reparateur_id: 'r1',
  reparateur_nom: 'Yao Plomberie',
  type: 'initial',
  statut: 'proposee',
  description: 'Fuite sous évier',
  pieces: [],
  prix_main_oeuvre: 15_000,
  prix_materiaux: 5_000,
  delai_heures: 24,
  cout_total: 20_000,
  prix_client_minimum: 26_000,
  sollicitee_le: '2026-12-01T08:00:00Z',
  repondu_le: '2026-12-01T09:00:00Z',
}

/** Faux calcul du back : 20 000 de coûts, marge minimale atteinte à 26 000. */
function simuler(prix: number): Simulation {
  const frais = Math.round(prix * 0.02)
  const marge = prix - 20_000 - frais
  return {
    offre_id: 'o1',
    cout_main_oeuvre: 15_000,
    cout_materiaux: 5_000,
    cout_visite: 0,
    cout_total: 20_000,
    prix_minimum: 26_000,
    prix_cible_bas: 28_000,
    prix_cible_haut: 32_000,
    prix_client: prix,
    acompte: Math.round(prix * 0.3),
    frais,
    marge,
    taux_marge: Math.round((marge * 1000) / prix),
    respecte_le_minimum: prix >= 26_000,
    dans_la_cible: prix >= 28_000 && prix <= 32_000,
  }
}

function afficher(role: Role) {
  const envois: unknown[] = []
  serveur.use(
    http.get(url('/api/v1/demandes/d1/devis/simulation'), ({ request }) =>
      HttpResponse.json(simuler(Number(new URL(request.url).searchParams.get('prix_client')))),
    ),
    http.post(url('/api/v1/demandes/d1/devis'), async ({ request }) => {
      envois.push(await request.json())
      return HttpResponse.json({ id: 'dv1' }, { status: 201 })
    }),
  )
  const surFin = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PreparerDevis demandeId="d1" offre={OFFRE} role={role} surFin={surFin} />
    </QueryClientProvider>,
  )
  return { envois, surFin, utilisateur: userEvent.setup() }
}

describe('PreparerDevis', () => {
  it('part du prix minimum et envoie le devis', async () => {
    const { envois, surFin, utilisateur } = afficher('operateur')

    expect(await screen.findByText('Marge suffisante, hors de la fourchette visée.')).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: /Envoyer le devis/ }))

    await vi.waitFor(() => expect(surFin).toHaveBeenCalled())
    expect(envois).toEqual([{ offre_id: 'o1', prix_client: 26_000, objet: null, derogation_motif: null }])
  })

  it('bloque un opérateur sous la marge minimale', async () => {
    const { utilisateur } = afficher('operateur')
    const prix = await screen.findByLabelText('Prix client (F CFA)')

    await utilisateur.clear(prix)
    await utilisateur.type(prix, '22000')

    expect(await screen.findByText(/Seul un administrateur peut déroger/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Envoyer le devis/ })).toBeDisabled()
  })

  it('laisse un administrateur déroger avec un motif', async () => {
    const { envois, utilisateur } = afficher('admin')
    const prix = await screen.findByLabelText('Prix client (F CFA)')

    await utilisateur.clear(prix)
    await utilisateur.type(prix, '22000')
    const motif = await screen.findByLabelText('Motif de la dérogation')
    expect(screen.getByRole('button', { name: /Envoyer le devis/ })).toBeDisabled()
    await utilisateur.type(motif, 'Client fidèle')
    await utilisateur.click(screen.getByRole('button', { name: /Envoyer le devis/ }))

    await vi.waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ prix_client: 22_000, derogation_motif: 'Client fidèle' })
  })
})
