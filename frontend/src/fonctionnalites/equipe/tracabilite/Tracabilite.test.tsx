import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { EntreeJournal, ResumeArgent, Sante as DonneesSante, Transaction } from '@/api/tracabilite'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { Journal } from './Journal'
import { problemesSante } from './phrases'
import { Sante } from './Sante'
import { Transactions } from './Transactions'

const RESUME: ResumeArgent = {
  depuis: '2026-12-07',
  jusqu_au: '2026-12-08',
  jours: [
    { jour: '2026-12-07', entrant: 100_000, sortant: 0, nombre: 1 },
    { jour: '2026-12-08', entrant: 50_000, sortant: 80_000, nombre: 2 },
  ],
  semaines: [
    {
      debut: '2026-12-07',
      ouverture: 100_000,
      cloture: 50_000,
      haut: 100_000,
      bas: 50_000,
      total: 150_000,
      meilleur_jour: '2026-12-07',
    },
  ],
  totaux: { entrant: 150_000, sortant: 80_000, frais: 0, net: 70_000, nombre: 3, annules: 0 },
}

const ANNULEE: Transaction = {
  id: 't1',
  cree_le: '2026-12-08T10:00:00Z',
  sens: 'entrant',
  objet: 'acompte',
  montant: 50_000,
  frais: 0,
  moyen: 'wave',
  reference_externe: 'W-1',
  statut: 'annule',
  demande_id: 'd1',
  demande_reference: 'BC-0001',
  reparateur_nom: null,
  enregistre_par_nom: 'Koffi',
  annule_le: '2026-12-08T11:00:00Z',
  annule_par_nom: 'Admin',
  annulation_motif: 'Doublon',
}

const SANTE: DonneesSante = {
  demarre_le: '2026-12-21T08:00:00Z',
  requetes: 120,
  erreurs_serveur: 0,
  refus_client: 3,
  p50_ms: 12,
  p95_ms: 90,
  base_ms: 2,
  base_ok: true,
  routes_lentes: [{ route: '/api/v1/demandes', requetes: 40, erreurs: 0, p50_ms: 20, p95_ms: 80 }],
  routes_en_erreur: [],
  taches_en_retard: 0,
}

describe('traçabilité', () => {
  it('montre les totaux et chaque mouvement, avec qui l’a annulé', async () => {
    serveur.use(
      http.get(url('/api/v1/admin/transactions/resume'), () => HttpResponse.json(RESUME)),
      http.get(url('/api/v1/admin/transactions'), () => HttpResponse.json([ANNULEE])),
    )
    await afficherAvecRouteur(<Transactions />)
    expect(await screen.findByText('Reste à BARA’CHAP')).toBeInTheDocument()
    expect(await screen.findByText('BC-0001')).toBeInTheDocument()
    expect(screen.getByText(/« Doublon »/)).toBeInTheDocument()
    expect(screen.getByText(/saisi par Koffi/)).toBeInTheDocument()
  })

  it('filtre par moyen de paiement, chaque puce avec son logo', async () => {
    const moyens: (string | null)[] = []
    serveur.use(
      http.get(url('/api/v1/admin/transactions/resume'), () => HttpResponse.json(RESUME)),
      http.get(url('/api/v1/admin/transactions'), ({ request }) => {
        moyens.push(new URL(request.url).searchParams.get('moyen'))
        return HttpResponse.json([ANNULEE])
      }),
    )
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Transactions />)
    await utilisateur.click(await screen.findByRole('radio', { name: 'Orange Money' }))

    expect(screen.getByRole('radio', { name: 'Orange Money' })).toHaveAttribute('aria-checked', 'true')
    await screen.findByText('BC-0001')
    expect(moyens.at(-1)).toBe('orange_money')
  })

  it('raconte le journal et charge la suite', async () => {
    const entree: EntreeJournal = {
      quand: '2026-12-08T10:00:00Z',
      genre: 'retenue',
      auteur_nom: null,
      demande_id: 'd1',
      demande_reference: 'BC-0001',
      montant: 5_000,
      motif: 'Retard',
    }
    serveur.use(http.get(url('/api/v1/admin/journal'), () => HttpResponse.json({ entrees: [entree], suivant: 'x' })))
    await afficherAvecRouteur(<Journal />)
    expect(await screen.findByText(/Retenue de 5/)).toBeInTheDocument()
    expect(screen.getByText(/La plateforme/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voir plus ancien' })).toBeInTheDocument()
  })

  it('dit simplement si le serveur va bien', async () => {
    serveur.use(http.get(url('/api/v1/admin/sante'), () => HttpResponse.json(SANTE)))
    await afficherAvecRouteur(<Sante />)
    expect(await screen.findByText('Tout fonctionne normalement.')).toBeInTheDocument()
    expect(problemesSante({ ...SANTE, base_ok: false, taches_en_retard: 2 })).toEqual([
      'La base de données ne répond pas.',
      '2 tâches planifiées en retard.',
    ])
  })
})
