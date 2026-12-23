import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import type { InteretInterne } from '@/api/activite-equipe'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { PrestatairesInteresses } from './PrestatairesInteresses'

const interet = (surcharge: Partial<InteretInterne>): InteretInterne => ({
  reparateur_id: 'r1',
  nom: 'Koné Services',
  telephone: '+2250700000012',
  metiers: ['plomberie'],
  communes: ['yopougon'],
  disponible: true,
  a_photo: false,
  en_regle: true,
  deja_consulte: false,
  cree_le: '2026-12-12T14:40:00Z',
  ...surcharge,
})

describe('PrestatairesInteresses', () => {
  it('liste les intéressés et branche « Consulter » sur le flux d’offres', async () => {
    serveur.use(
      http.get(url('/api/v1/demandes/d1/interets'), () =>
        HttpResponse.json([
          interet({}),
          interet({ reparateur_id: 'r2', nom: 'Yao Plomberie', communes: ['cocody'], deja_consulte: true }),
        ]),
      ),
    )
    const surConsulter = vi.fn()
    await afficherAvecRouteur(
      <PrestatairesInteresses demandeId="d1" communeDemande="yopougon" surConsulter={surConsulter} />,
    )

    expect(await screen.findByRole('link', { name: 'Koné Services' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Appeler Koné Services au 07 00 00 00 12' })).toHaveAttribute(
      'href',
      'tel:+2250700000012',
    )
    expect(screen.getAllByText('Dans la commune')).toHaveLength(1)
    expect(screen.getByText('Consulté')).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Consulter' }))
    expect(surConsulter).toHaveBeenCalledWith('r1')
  })

  it('sans consultation ouverte, pas de bouton', async () => {
    serveur.use(http.get(url('/api/v1/demandes/d1/interets'), () => HttpResponse.json([interet({})])))
    await afficherAvecRouteur(
      <PrestatairesInteresses
        demandeId="d1"
        communeDemande="cocody"
        aide="Prenez la demande en charge pour pouvoir les consulter."
      />,
    )

    expect(await screen.findByText('Prenez la demande en charge pour pouvoir les consulter.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Consulter' })).not.toBeInTheDocument()
  })

  it('personne d’intéressé : rien n’est affiché', async () => {
    serveur.use(http.get(url('/api/v1/demandes/d1/interets'), () => HttpResponse.json([])))
    const { container } = await afficherAvecRouteur(<PrestatairesInteresses demandeId="d1" communeDemande="cocody" />)
    await new Promise((r) => setTimeout(r, 50))
    expect(container.textContent).toBe('')
  })
})
