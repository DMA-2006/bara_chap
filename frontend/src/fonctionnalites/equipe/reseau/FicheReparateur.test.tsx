import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import type { DossierCandidat, ProfilPrestataire, ReparateurInterne } from '@/api/reseau-reparateurs'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { FicheReparateur } from './FicheReparateur'

// Leaflet a besoin d'un vrai navigateur (ResizeObserver, tailles) : ici, on ne garde que le nom de la carte.
vi.mock('@/composants/carte/CarteIntegree', () => ({
  CarteIntegree: ({ libelle }: { libelle: string }) => <div role="img" aria-label={libelle} />,
}))

const FICHE: ReparateurInterne = {
  id: 'r1',
  nom: 'Bamba Froid',
  telephone: '+2250700000031',
  metiers: ['climatisation'],
  communes: ['yopougon'],
  numero_paiement: '+2250700000031',
  moyen_paiement: null,
  statut: 'a_examiner',
  contrat_signe_le: null,
  actif: true,
  score_interne: null,
  identite_verifiee_le: null,
  a_une_photo: false,
  a_une_piece_identite: true,
  inscrit_le: '2026-12-01T10:00:00Z',
  envoye_le: '2026-12-02T10:00:00Z',
}

const DOSSIER: DossierCandidat = {
  id: 'r1',
  nom: 'Bamba Froid',
  telephone: '+2250700000031',
  statut: 'a_examiner',
  metiers: ['climatisation'],
  communes: ['yopougon'],
  numero_paiement: '+2250700000031',
  moyen_paiement: null,
  reference_nom: 'Patron Koffi',
  reference_telephone: '+2250700000099',
  a_une_photo: false,
  a_une_piece_identite: true,
  preuves: [{ id: 'p1', type: 'diplome', cree_le: '2026-12-01T11:00:00Z' }],
  manques: [],
  envoye_le: '2026-12-02T10:00:00Z',
  motif_refus: null,
  inscrit_le: '2026-12-01T10:00:00Z',
  contrat_signe_le: null,
  identite_verifiee_le: null,
}

const PROFIL: ProfilPrestataire = {
  id: 'r1',
  nom: 'Bamba Froid',
  metiers: ['climatisation'],
  communes: ['yopougon'],
  description: 'Climatiseurs : pose, recharge de gaz et entretien.',
  disponible: true,
  horaires: [
    { jour: 'lun', debut: '08:00', fin: '12:00' },
    { jour: 'lun', debut: '14:00', fin: '18:00' },
    { jour: 'sam', debut: '09:00', fin: '13:00' },
  ],
  telephone: '+2250700000031',
  a_photo: false,
  nb_missions_terminees: 7,
  membre_depuis: '2026-03-10T10:00:00Z',
  badges: ['telephone', 'reference'],
  distance_km: null,
  distance_approx: true,
  position_approx: { latitude: 5.34, longitude: -4.085 },
  realisations: [{ id: 'ph1', legende: 'Split posé à Yopougon', cree_le: '2026-12-01T10:00:00Z' }],
}

function brancher() {
  let dossier = DOSSIER
  const appels: { chemin: string; corps: unknown }[] = []
  const noter = async (chemin: string, request: Request) => {
    const texte = await request.text()
    appels.push({ chemin, corps: texte ? JSON.parse(texte) : null })
  }
  serveur.use(
    http.get(url('/api/v1/reparateurs/r1'), () =>
      HttpResponse.json({ ...FICHE, ...dossier, score_interne: null, actif: true }),
    ),
    http.get(url('/api/v1/admin/reparateurs/r1/dossier'), () => HttpResponse.json(dossier)),
    http.get(url('/api/v1/prestataires/r1'), () => HttpResponse.json(PROFIL)),
    http.get(url('/api/v1/prestataires/r1/realisations/ph1'), () => new HttpResponse(null, { status: 404 })),
    http.patch(url('/api/v1/admin/reparateurs/r1'), async ({ request }) => {
      await noter('modifier', request.clone())
      dossier = { ...dossier, ...((await request.json()) as Partial<DossierCandidat>) }
      return HttpResponse.json({ ...FICHE, ...dossier })
    }),
    http.post(url('/api/v1/admin/reparateurs/r1/valider'), async ({ request }) => {
      await noter('valider', request)
      dossier = { ...dossier, statut: 'valide' }
      return HttpResponse.json({ ...FICHE, ...dossier })
    }),
    http.post(url('/api/v1/admin/reparateurs/r1/refuser'), async ({ request }) => {
      await noter('refuser', request.clone())
      const { motif } = (await request.json()) as { motif: string }
      dossier = { ...dossier, statut: 'refuse', motif_refus: motif }
      return HttpResponse.json({ ...FICHE, ...dossier })
    }),
  )
  return appels
}

describe('FicheReparateur', () => {
  it('l’administrateur constate contrat et identité, puis valide', async () => {
    const appels = brancher()
    await afficherAvecRouteur(<FicheReparateur reparateurId="r1" role="admin" />)
    const utilisateur = userEvent.setup()

    expect(
      // Premier affichage : la fiche charge plusieurs requêtes, lentes quand toute la suite tourne.
      await screen.findByText(
        /Pour valider, il manque : contrat signé, pièce d’identité vérifiée/,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Valider le réparateur' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Afficher : Pièce d’identité' })).toBeInTheDocument()
    await utilisateur.type(screen.getByLabelText('Contrat signé le'), '2026-12-03')
    await utilisateur.type(screen.getByLabelText('Pièce d’identité vérifiée le'), '2026-12-03')
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer les vérifications' }))

    const valider = screen.getByRole('button', { name: 'Valider le réparateur' })
    await expect.poll(() => valider.hasAttribute('disabled')).toBe(false)
    await utilisateur.click(valider)

    expect(await screen.findByRole('button', { name: 'Suspendre' })).toBeInTheDocument()
    expect(appels).toEqual([
      { chemin: 'modifier', corps: { contrat_signe_le: '2026-12-03', identite_verifiee_le: '2026-12-03' } },
      { chemin: 'valider', corps: null },
    ])
  })

  it('refuse avec le motif que le candidat lira', async () => {
    const appels = brancher()
    await afficherAvecRouteur(<FicheReparateur reparateurId="r1" role="admin" />)
    const utilisateur = userEvent.setup()

    await utilisateur.click(await screen.findByRole('button', { name: 'Refuser' }))
    await utilisateur.type(screen.getByLabelText('Ce que le candidat doit corriger'), 'Photo floue')
    await utilisateur.click(screen.getByRole('button', { name: 'Refuser la candidature' }))

    expect(await screen.findByText(/Motif du dernier refus, lu par le candidat : Photo floue/)).toBeInTheDocument()
    expect(appels).toEqual([{ chemin: 'refuser', corps: { motif: 'Photo floue' } }])
  })

  it('un opérateur voit la fiche, pas le dossier', async () => {
    brancher()
    await afficherAvecRouteur(<FicheReparateur reparateurId="r1" role="operateur" />)

    expect(await screen.findByText('Bamba Froid')).toBeInTheDocument()
    expect(screen.getByText(/Seul un administrateur examine les candidatures/)).toBeInTheDocument()
    expect(screen.queryByText('Dossier de candidature')).not.toBeInTheDocument()
  })

  it('montre le profil public : badges, description, horaires, réalisations', async () => {
    brancher()
    await afficherAvecRouteur(<FicheReparateur reparateurId="r1" role="operateur" />)

    expect(await screen.findByText('Climatiseurs : pose, recharge de gaz et entretien.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Carte de la zone du réparateur' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Badges de confiance' })).toHaveTextContent(
      'Téléphone renseignéRéférence renseignée',
    )
    expect(screen.getByText('08:00 – 12:00, 14:00 – 18:00')).toBeInTheDocument()
    expect(screen.getByText('Samedi')).toBeInTheDocument()
    expect(screen.getByText('Missions réalisées').previousSibling).toHaveTextContent('7')
    expect(screen.getByText('Split posé à Yopougon')).toBeInTheDocument()
  })
})
