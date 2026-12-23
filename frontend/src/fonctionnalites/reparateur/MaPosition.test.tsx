import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'

import type { PointGeo } from '@/lib/geo/distance'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { MaPosition } from './MaPosition'

// La carte (Leaflet) est testée à part : ici, un bouton pose l'épingle à Yopougon.
vi.mock('@/composants/carte/ChoixPosition', () => ({
  ChoixPosition: ({ surChoix }: { surChoix: (c: PointGeo & { commune: string; pluscode: string }) => void }) => (
    <button
      type="button"
      onClick={() => surChoix({ latitude: 5.3364, longitude: -4.089, commune: 'yopougon', pluscode: '6CQQ8WP6+HC' })}
    >
      Poser l’épingle
    </button>
  ),
}))

it('enregistre la position choisie et le confirme', async () => {
  let corps: unknown
  serveur.use(
    http.get(url('/api/v1/moi/prestataire'), () => HttpResponse.json({ id: 'p1', position: null })),
    http.put(url('/api/v1/moi/position'), async ({ request }) => {
      corps = await request.json()
      return HttpResponse.json({
        latitude: 5.3364,
        longitude: -4.089,
        precision_m: null,
        maj_le: '2026-12-14T12:00:00Z',
        commune: 'yopougon',
        libelle: 'Yopougon',
      })
    }),
  )
  const utilisateur = userEvent.setup()
  await afficherAvecRouteur(<MaPosition />)

  const poser = await screen.findByRole('button', { name: 'Poser l’épingle' })
  expect(screen.getByRole('button', { name: 'Enregistrer ma position' })).toBeDisabled()
  await utilisateur.click(poser)
  await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer ma position' }))

  expect(await screen.findByText('Position enregistrée')).toBeInTheDocument()
  expect(corps).toEqual({ latitude: 5.3364, longitude: -4.089, precision_m: null })
})
