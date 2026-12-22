import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Suivi } from '@/api/suivi'
import { reinitialiserPosition } from '@/lib/geo/usePosition'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { PartageTrajet } from './PartageTrajet'
import { SuiviEnDirect } from './SuiviEnDirect'

vi.mock('@/composants/carte/CarteIntegree', () => ({
  CarteIntegree: ({ libelle, etiquetteLigne }: { libelle: string; etiquetteLigne?: string | null }) => (
    <div role="img" aria-label={libelle}>
      {etiquetteLigne}
    </div>
  ),
}))

const MISSION = '11111111-1111-4111-8111-111111111111'
const DEMANDE = '22222222-2222-4222-8222-222222222222'

const EN_ROUTE: Suivi = {
  etat: 'en_route',
  position: { latitude: 5.35, longitude: -4.0 },
  precision_m: 12,
  depart_le: new Date().toISOString(),
  maj_le: new Date().toISOString(),
  destination: { latitude: 5.36, longitude: -3.97 },
  distance_km: 2.4,
  chemin: [
    { latitude: 5.35, longitude: -4.0 },
    { latitude: 5.355, longitude: -3.99 },
    { latitude: 5.36, longitude: -3.97 },
  ],
  distance_route_km: 3.1,
  duree_min: 9,
  chemin_approximatif: false,
}

const montres = new Set<number>()

beforeEach(() => {
  reinitialiserPosition()
  sessionStorage.clear()
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (succes: PositionCallback) =>
        succes({ coords: { latitude: 5.35, longitude: -4.0, accuracy: 12 } } as GeolocationPosition),
      watchPosition: () => {
        const id = montres.size + 1
        montres.add(id)
        return id
      },
      clearWatch: (id: number) => montres.delete(id),
    },
  })
})

afterEach(() => montres.clear())

describe('le réparateur partage son trajet', () => {
  it('« Je pars » envoie la position, suit le téléphone, puis s’arrête', async () => {
    const envois: unknown[] = []
    let suivi: Suivi = { etat: 'inactif', chemin_approximatif: false }
    serveur.use(
      http.get(url(`/api/v1/moi/interventions/${MISSION}/trajet`), () => HttpResponse.json(suivi)),
      http.put(url(`/api/v1/moi/interventions/${MISSION}/trajet`), async ({ request }) => {
        envois.push(await request.json())
        suivi = EN_ROUTE
        return HttpResponse.json(suivi)
      }),
      http.post(url(`/api/v1/moi/interventions/${MISSION}/trajet/arreter`), () => {
        suivi = { etat: 'inactif', chemin_approximatif: false }
        return HttpResponse.json(suivi)
      }),
    )
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<PartageTrajet missionId={MISSION} />)

    await utilisateur.click(await screen.findByRole('button', { name: /Je pars chez le client/ }))
    expect(await screen.findByText('Le client vous voit arriver')).toBeInTheDocument()
    expect(envois[0]).toEqual({ latitude: 5.35, longitude: -4, precision_m: 12 })
    expect(montres.size).toBe(1)

    await utilisateur.click(screen.getByRole('button', { name: /Arrêter le partage/ }))
    expect(await screen.findByRole('button', { name: /Je pars chez le client/ })).toBeInTheDocument()
    expect(montres.size).toBe(0)
  })

  it('explique un refus de la position sans rien envoyer', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_: PositionCallback, echec: PositionErrorCallback) =>
          echec({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError),
      },
    })
    serveur.use(
      http.get(url(`/api/v1/moi/interventions/${MISSION}/trajet`), () =>
        HttpResponse.json({ etat: 'inactif', chemin_approximatif: false }),
      ),
    )
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<PartageTrajet missionId={MISSION} />)

    await utilisateur.click(await screen.findByRole('button', { name: /Je pars chez le client/ }))
    expect(await screen.findByText(/autorisez-la dans les réglages/)).toBeInTheDocument()
  })
})

describe('le client voit son réparateur arriver', () => {
  it('montre la carte, le chemin et le temps de trajet', async () => {
    serveur.use(http.get(url(`/api/v1/demandes/${DEMANDE}/suivi`), () => HttpResponse.json(EN_ROUTE)))
    await afficherAvecRouteur(<SuiviEnDirect demandeId={DEMANDE} nom="Yao Kouassi" />)

    expect(await screen.findByText('Yao Kouassi est en route')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Carte : Yao Kouassi et le lieu' })).toHaveTextContent('9 min')
    expect(screen.getByText(/3,1\s*km par la route/)).toBeInTheDocument()
  })

  it('signale un signal perdu', async () => {
    serveur.use(
      http.get(url(`/api/v1/demandes/${DEMANDE}/suivi`), () =>
        HttpResponse.json({ ...EN_ROUTE, etat: 'signal_perdu' }),
      ),
    )
    await afficherAvecRouteur(<SuiviEnDirect demandeId={DEMANDE} nom={null} defaut="Le réparateur" />)
    expect(await screen.findByText(/Signal perdu/)).toBeInTheDocument()
    expect(screen.getByText('Le réparateur est en route')).toBeInTheDocument()
  })

  it('ne montre rien hors du trajet', async () => {
    serveur.use(http.get(url(`/api/v1/demandes/${DEMANDE}/suivi`), () => HttpResponse.json({ etat: 'arrive' })))
    const { container } = await afficherAvecRouteur(<SuiviEnDirect demandeId={DEMANDE} nom="Yao" />)
    await new Promise((r) => setTimeout(r, 50))
    expect(container.querySelector('section')).toBeNull()
  })
})
