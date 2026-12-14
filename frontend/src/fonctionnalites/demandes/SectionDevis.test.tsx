import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { DevisClient, PaiementClient } from '@/api/devis-client'
import { serveur, url } from '@/test/serveur'

import { SectionDevis } from './SectionDevis'

const DEVIS: DevisClient = {
  id: 'dv1',
  demande_id: 'd1',
  type: 'initial',
  statut: 'envoye',
  objet: null,
  prix_client: 36_000,
  acompte: 14_400,
  mention: 'Sous réserve de diagnostic sur place',
  cree_le: '2026-12-10T16:16:00Z',
  expire_le: '2026-12-13T16:16:00Z',
  repondu_le: null,
}

/** Faux back : la liste des devis suit les réponses du client. */
function brancher(depart: DevisClient[], paiements: PaiementClient[] = [], aCodeSecret = false) {
  let devis = depart
  const corps: unknown[] = []
  serveur.use(
    http.get(url('/api/v1/moi'), () => HttpResponse.json({ a_code_secret: aCodeSecret })),
    http.get(url('/api/v1/demandes/d1/devis'), () => HttpResponse.json(devis)),
    http.get(url('/api/v1/demandes/d1/paiements'), () => HttpResponse.json(paiements)),
    http.post(url('/api/v1/demandes/d1/devis/dv1/accepter'), async ({ request }) => {
      const recu = (await request.json()) as { code_secret?: string } | null
      if (aCodeSecret && recu?.code_secret !== '2468') {
        return HttpResponse.json(
          { detail: 'Code secret incorrect : encore 4 essais avant le blocage', code: 'code_secret_invalide' },
          { status: 403 },
        )
      }
      devis = [{ ...DEVIS, statut: 'accepte', repondu_le: '2026-12-10T17:00:00Z' }]
      return HttpResponse.json(devis[0])
    }),
    http.post(url('/api/v1/demandes/d1/devis/dv1/refuser'), async ({ request }) => {
      corps.push(await request.json())
      devis = [{ ...DEVIS, statut: 'refuse' }]
      return HttpResponse.json(devis[0])
    }),
  )
  return corps
}

function afficher() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SectionDevis demandeId="d1" statut="DEVIS_ENVOYE" />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('SectionDevis', () => {
  it('fait confirmer le montant, accepte, puis annonce l’acompte à verser', async () => {
    brancher([DEVIS])
    const utilisateur = afficher()

    expect(await screen.findByText('Votre devis')).toBeInTheDocument()
    expect(screen.getByText(/36\s000\sF\sCFA/)).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Accepter le devis' }))
    expect(screen.getByText(/vous vous engagez à verser un acompte/)).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Je confirme' }))

    expect(await screen.findByText(/Devis accepté le/)).toBeInTheDocument()
    expect(screen.getByText(/Prochaine étape : verser l’acompte/)).toHaveTextContent(/14\s400\sF\sCFA/)
    expect(screen.queryByRole('button', { name: 'Accepter le devis' })).not.toBeInTheDocument()
  })

  it('refuse avec un motif', async () => {
    const corps = brancher([DEVIS])
    const utilisateur = afficher()

    await utilisateur.click(await screen.findByRole('button', { name: 'Refuser' }))
    await utilisateur.type(screen.getByLabelText('Pourquoi ? (facultatif)'), 'Trop cher')
    await utilisateur.click(screen.getByRole('button', { name: 'Refuser le devis' }))

    expect(await screen.findByText(/Refusé/)).toBeInTheDocument()
    expect(corps).toEqual([{ motif: 'Trop cher' }])
  })

  it('déduit ce qui est déjà versé de l’acompte attendu', async () => {
    brancher(
      [{ ...DEVIS, statut: 'accepte', repondu_le: '2026-12-10T17:00:00Z' }],
      [
        {
          id: 'p1',
          objet: 'acompte',
          montant: 10_000,
          moyen: 'wave',
          reference_externe: 'W-1',
          cree_le: '2026-12-10T18:00:00Z',
        },
      ],
    )
    afficher()

    expect(await screen.findByText(/Prochaine étape/)).toHaveTextContent(/4\s400\sF\sCFA/)
    expect(screen.getByText(/déjà reçu/)).toHaveTextContent(/10\s000\sF\sCFA/)
  })

  it('demande le code secret quand le compte en a un, et redemande après un code faux', async () => {
    brancher([DEVIS], [], true)
    const utilisateur = afficher()

    await utilisateur.click(await screen.findByRole('button', { name: 'Accepter le devis' }))
    await utilisateur.click(screen.getByRole('button', { name: 'Je confirme' }))
    const pave = await screen.findByRole('dialog', { name: 'Code secret' })
    expect(pave).toBeInTheDocument()

    for (const chiffre of ['1', '1', '1', '1']) await utilisateur.click(screen.getByRole('button', { name: chiffre }))
    expect(await screen.findByText(/encore 4 essais/)).toBeInTheDocument()
    expect(screen.getByRole('status', { name: /0 chiffre saisi sur 4/ })).toBeInTheDocument()

    await utilisateur.keyboard('2468')
    expect(await screen.findByText(/Devis accepté le/)).toBeInTheDocument()
  })

  it('bloque le pavé après trop d’erreurs', async () => {
    brancher([DEVIS], [], true)
    serveur.use(
      http.post(url('/api/v1/demandes/d1/devis/dv1/accepter'), () =>
        HttpResponse.json(
          { detail: 'Trop d’erreurs de code secret : réessayez dans 15 min', code: 'code_secret_bloque' },
          { status: 429, headers: { 'Retry-After': '900' } },
        ),
      ),
    )
    const utilisateur = afficher()

    await utilisateur.click(await screen.findByRole('button', { name: 'Accepter le devis' }))
    await utilisateur.click(screen.getByRole('button', { name: 'Je confirme' }))
    await utilisateur.keyboard('1234')
    expect(await screen.findByText(/réessayez dans 15 min/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '5' })).toBeDisabled()
  })
})
