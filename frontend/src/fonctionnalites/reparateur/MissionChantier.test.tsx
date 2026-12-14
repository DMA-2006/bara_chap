import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Mission } from '@/api/reparateur'
import { baseEnvois } from '@/lib/file-envoi'
import { plusCodeCourt } from '@/lib/geo/pluscode'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { MissionChantier } from './MissionChantier'

// La compression passe par un canvas, absent de jsdom : on garde la photo telle quelle.
// Leaflet a besoin d'un vrai navigateur (ResizeObserver, tailles) : la carte est testée à part.
vi.mock('@/composants/carte/CarteIntegree', () => ({ CarteIntegree: () => null }))
vi.mock('@/lib/photo', () => ({ compresserPhoto: async (photo: File) => photo }))

const MISSION: Mission = {
  id: 'i1',
  demande_id: 'd1',
  etat: 'affectee',
  creneau_debut: '2026-12-15T09:00:00Z',
  creneau_fin: '2026-12-15T11:00:00Z',
  debut_le: null,
  fin_le: null,
  validee_le: null,
  fin_garantie_le: null,
  reference: 'BC-2026-000001',
  categorie: 'plomberie',
  urgence: 'urgente',
  commune: 'cocody',
  description: 'Fuite sous l’évier de la cuisine.',
  pieces: [],
  lieu: {
    entreprise_nom: 'Maquis Chez Awa',
    adresse: 'Riviera 2',
    latitude: 5.36,
    longitude: -3.97,
    contact_nom: 'Awa',
    contact_telephone: '+2250700000021',
    lien_carte: 'https://www.google.com/maps/dir/?api=1&destination=5.36,-3.97',
  },
  prix_main_oeuvre: 15_000,
  prix_materiaux: 8_000,
  photos_avant: [],
  photos_apres: [],
  justificatifs: [],
  photos_requises: 2,
  complements: [],
  retours: [],
}

const photo = (nom: string) => new File(['photo'], nom, { type: 'image/jpeg' })

beforeEach(async () => {
  await baseEnvois.envois.clear()
  // Sur le chantier, sans réseau : seules les lectures déjà en cache répondent.
  // Un appel à `use` place ses gestionnaires avant ceux des appels précédents.
  serveur.use(http.all('*', () => HttpResponse.error()))
  serveur.use(
    http.get(url('/api/v1/moi/interventions/i1'), () => HttpResponse.json(MISSION)),
    http.get(url('/api/v1/moi/fils'), () => HttpResponse.json([])),
  )
})

describe('MissionChantier', () => {
  it('démarre sans réseau une fois les photos « avant » prises, dans le bon ordre', async () => {
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<MissionChantier missionId="i1" />)

    expect(await screen.findByText('1. Photos avant travaux')).toBeInTheDocument()
    // Y aller sans quitter l'application : aucun lien vers une application de cartes.
    expect(screen.getByRole('heading', { name: 'Y aller' })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(plusCodeCourt(5.36, -3.97).replace('+', '\\+')))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:+2250700000021')
    for (const lien of screen.queryAllByRole('link')) {
      expect(lien.getAttribute('href') ?? '').not.toMatch(/google|waze|maps\.apple/)
    }
    const demarrer = screen.getByRole('button', { name: 'Démarrer les travaux' })
    expect(demarrer).toBeDisabled()

    await utilisateur.upload(screen.getByLabelText('Prendre des photos'), [photo('a.jpg'), photo('b.jpg')])
    expect(await screen.findByText(/2 photo\(s\) dont 2 en attente d’envoi/)).toBeInTheDocument()
    await vi.waitFor(() => expect(demarrer).toBeEnabled())
    await utilisateur.click(demarrer)

    expect(await screen.findByText('2. Photos après travaux')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Terminer la mission' })).toBeDisabled()
    const file = await baseEnvois.envois.orderBy('cree_le').toArray()
    expect(file.map((e) => e.chemin)).toEqual([
      '/api/v1/moi/interventions/i1/photos',
      '/api/v1/moi/interventions/i1/photos',
      '/api/v1/moi/interventions/i1/demarrer',
    ])
    expect(file[0]?.corps.type === 'formulaire' && file[0].corps.champs.phase).toBe('avant')
    expect(file[2]?.corps).toEqual({ type: 'json', donnees: {} })
  })

  it('bloque la fin tant qu’un travail en plus attend le client', async () => {
    serveur.use(
      http.get(url('/api/v1/moi/interventions/i1'), () =>
        HttpResponse.json({
          ...MISSION,
          etat: 'en_cours',
          photos_apres: [
            { id: 'p1', type: 'photo', type_mime: 'image/jpeg', taille: 10 },
            { id: 'p2', type: 'photo', type_mime: 'image/jpeg', taille: 10 },
          ],
          complements: [
            {
              offre_id: 'o2',
              description: 'Remplacer le siphon',
              prix_main_oeuvre: 5_000,
              prix_materiaux: 3_000,
              reponse: 'en_attente',
              demande_le: '2026-12-15T10:00:00Z',
            },
          ],
        }),
      ),
    )
    await afficherAvecRouteur(<MissionChantier missionId="i1" />)

    expect(await screen.findByText('Un travail en plus attend la réponse du client.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Terminer la mission' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Signaler un travail en plus' })).not.toBeInTheDocument()
  })
})
