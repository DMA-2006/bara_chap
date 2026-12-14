/**
 * Le réseau de réparateurs, vu par l'équipe : candidatures à examiner, validation, suspension.
 *
 * La liste et la fiche sont lisibles par tout le personnel. Le dossier (référence, pièce
 * d'identité, preuves) et les décisions sont réservés à l'administrateur ; le back note
 * chaque ouverture du dossier, de la pièce d'identité et d'une preuve.
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'

export type ReparateurInterne = Schema<'ReparateurInterne'>
export type StatutReparateur = Schema<'StatutReparateur'>
export type DossierCandidat = Schema<'CandidatureAdmin'>

export const CLE_RESEAU = ['reparateurs'] as const

/** Dans l'ordre où l'équipe les traite : d'abord ce qui attend une décision. */
export const ONGLETS_RESEAU: readonly { statut: StatutReparateur; libelle: string }[] = [
  { statut: 'a_examiner', libelle: 'À examiner' },
  { statut: 'valide', libelle: 'Validés' },
  { statut: 'en_attente', libelle: 'Inscriptions en cours' },
  { statut: 'refuse', libelle: 'Refusés' },
  { statut: 'suspendu', libelle: 'Suspendus' },
]

export const STATUTS_REPARATEUR: Readonly<Record<StatutReparateur, { libelle: string; classes: string }>> = {
  en_attente: { libelle: 'Inscription en cours', classes: 'bg-muted text-muted-foreground' },
  a_examiner: { libelle: 'À examiner', classes: 'bg-amber-100 text-amber-900' },
  refuse: { libelle: 'Refusé', classes: 'bg-red-100 text-red-900' },
  valide: { libelle: 'Validé', classes: 'bg-emerald-100 text-emerald-900' },
  suspendu: { libelle: 'Suspendu', classes: 'bg-zinc-200 text-zinc-800' },
}

/** Reprend app/modules/reparateurs/service.py : un réparateur admis se suspend, il ne se refuse plus. */
export const REFUSABLES: ReadonlySet<StatutReparateur> = new Set(['en_attente', 'a_examiner', 'refuse'])

const chemin = (reparateurId: string) => ({ params: { path: { reparateur_id: reparateurId } } })

export const requeteReseau = (statut: StatutReparateur) =>
  queryOptions({
    queryKey: [...CLE_RESEAU, 'liste', statut],
    queryFn: () => exiger(api.GET('/api/v1/reparateurs', { params: { query: { statut, limite: 100 } } })),
  })

export const requeteDossierCandidat = (reparateurId: string) =>
  queryOptions({
    queryKey: [...CLE_RESEAU, reparateurId, 'dossier'],
    queryFn: () => exiger(api.GET('/api/v1/admin/reparateurs/{reparateur_id}/dossier', chemin(reparateurId))),
  })

/**
 * Images du dossier : hors de CLE_RESEAU, pour qu'une décision qui relit la fiche ne les
 * recharge pas (le back noterait une ouverture de plus). Jamais copiées hors ligne.
 */
const CLE_DOCUMENTS = ['documents-reparateur'] as const

function image(queryKey: readonly unknown[], lire: () => Promise<unknown>) {
  return queryOptions({
    queryKey,
    queryFn: async () => (await lire()) as Blob,
    staleTime: Infinity,
    gcTime: 0,
    meta: { persister: false },
  })
}

export const requetePhoto = (reparateurId: string) =>
  image([...CLE_DOCUMENTS, reparateurId, 'photo'], () =>
    exiger(api.GET('/api/v1/reparateurs/{reparateur_id}/photo', { ...chemin(reparateurId), parseAs: 'blob' })),
  )

export const requetePieceIdentite = (reparateurId: string) =>
  image([...CLE_DOCUMENTS, reparateurId, 'piece-identite'], () =>
    exiger(
      api.GET('/api/v1/admin/reparateurs/{reparateur_id}/piece-identite', { ...chemin(reparateurId), parseAs: 'blob' }),
    ),
  )

export const requetePreuve = (reparateurId: string, preuveId: string) =>
  image([...CLE_DOCUMENTS, reparateurId, 'preuves', preuveId], () =>
    exiger(
      api.GET('/api/v1/admin/reparateurs/{reparateur_id}/preuves/{preuve_id}', {
        params: { path: { reparateur_id: reparateurId, preuve_id: preuveId } },
        parseAs: 'blob',
      }),
    ),
  )

export function enregistrerVerifications(
  reparateurId: string,
  dates: { contrat_signe_le?: string; identite_verifiee_le?: string },
) {
  return exiger(api.PATCH('/api/v1/admin/reparateurs/{reparateur_id}', { ...chemin(reparateurId), body: dates }))
}

export function validerReparateur(reparateurId: string) {
  return exiger(api.POST('/api/v1/admin/reparateurs/{reparateur_id}/valider', chemin(reparateurId)))
}

export function refuserReparateur(reparateurId: string, motif: string) {
  return exiger(
    api.POST('/api/v1/admin/reparateurs/{reparateur_id}/refuser', { ...chemin(reparateurId), body: { motif } }),
  )
}

export function suspendreReparateur(reparateurId: string) {
  return exiger(api.POST('/api/v1/admin/reparateurs/{reparateur_id}/suspendre', chemin(reparateurId)))
}
