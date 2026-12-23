import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { type Consultation, TAILLE_PAGE } from '@/api/administration'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { Consultations } from './Consultations'
import { plageAffichee } from './plage-affichee'

const consultation = (i: number): Consultation => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  auteur_id: '00000000-0000-4000-8000-aaaaaaaaaaaa',
  auteur_nom: `Opérateur ${i}`,
  reparateur_id: '00000000-0000-4000-8000-bbbbbbbbbbbb',
  reparateur_nom: 'Yao Plomberie',
  objet: 'dossier',
  preuve_id: null,
  cree_le: '2026-12-21T09:00:00Z',
})

describe('Consultations', () => {
  it('pagine : 30 par page, suivante puis retour au début', async () => {
    const decalages: string[] = []
    serveur.use(
      http.get(url('/api/v1/admin/consultations'), ({ request }) => {
        const decalage = Number(new URL(request.url).searchParams.get('decalage') ?? 0)
        decalages.push(String(decalage))
        const total = 75
        const lignes = Array.from({ length: Math.max(0, Math.min(TAILLE_PAGE + 1, total - decalage)) }, (_, i) =>
          consultation(decalage + i + 1),
        )
        return HttpResponse.json(lignes)
      }),
    )
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Consultations />)

    expect(await screen.findByText(/^Opérateur 1$/)).toBeInTheDocument()
    expect(screen.queryByText(/^Opérateur 31$/)).not.toBeInTheDocument()
    expect(screen.getByText(/1 à 30/)).toBeInTheDocument()

    await utilisateur.click(screen.getByRole('button', { name: /Suivante/ }))
    await utilisateur.click(await screen.findByRole('button', { name: /Suivante/ }))
    expect(await screen.findByText(/^Opérateur 75$/)).toBeInTheDocument()
    expect(screen.getByText(/61 à 75/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Suivante/ })).toBeDisabled()

    await utilisateur.click(screen.getByRole('button', { name: 'Première page' }))
    expect(await screen.findByText(/^Opérateur 1$/)).toBeInTheDocument()
  })

  it('montre la barre même avec une seule page', async () => {
    serveur.use(http.get(url('/api/v1/admin/consultations'), () => HttpResponse.json([consultation(1)])))
    await afficherAvecRouteur(<Consultations />)
    expect(await screen.findByRole('navigation', { name: 'Pages' })).toBeInTheDocument()
    expect(plageAffichee(2, 5)).toBe('31 à 35')
  })
})
