import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { DossierCandidat, ReparateurInterne } from '@/api/reseau-reparateurs'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { FicheReparateur } from './FicheReparateur'

const FICHE: ReparateurInterne = {
  id: 'r1',
  nom: 'Bamba Froid',
  telephone: '+2250700000031',
  metiers: ['climatisation'],
  communes: ['yopougon'],
  numero_paiement: '+2250700000031',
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
      await screen.findByText(/Pour valider, il manque : contrat signé, pièce d’identité vérifiée/),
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
})
