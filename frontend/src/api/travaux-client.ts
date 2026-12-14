/**
 * Les travaux vus par le client : qui vient et quand, les preuves, la validation, la garantie.
 *
 * Valider, signaler un problème et signaler une panne partent en ligne, pas par la file
 * d'envoi : la réponse décide de la suite (paiement du réparateur, litige, retour sous
 * garantie) et le client doit savoir tout de suite si elle est prise. Le back ignore une
 * même réponse reçue deux fois.
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import { CLE_DEMANDES, type Statut } from '@/api/demandes'
import type { Schema } from '@/api/types'

export type InterventionClient = Schema<'InterventionClient'>
export type RetourClient = Schema<'RetourClient'>

/** Les statuts où un réparateur est programmé ou est passé (le back renvoie 404 avant). */
export const STATUTS_AVEC_TRAVAUX: ReadonlySet<Statut> = new Set([
  'AFFECTEE',
  'EN_COURS',
  'PREUVES_ENVOYEES',
  'VALIDEE',
  'FACTUREE',
  'CLOTUREE',
  'EN_LITIGE',
])

/** Reprend app/modules/garantie/service.py. */
export const STATUTS_SOUS_GARANTIE: ReadonlySet<Statut> = new Set(['VALIDEE', 'FACTUREE', 'CLOTUREE'])

export const STATUTS_RETOUR: Readonly<Record<RetourClient['statut'], string>> = {
  signale: 'Signalée, BARA’CHAP organise le retour',
  planifie: 'Retour du réparateur prévu',
  realise: 'Réparée',
  non_honore: 'Le réparateur n’est pas revenu : BARA’CHAP s’en occupe',
  refuse: 'Non couverte par la garantie',
}

const chemin = (demandeId: string) => ({ params: { path: { demande_id: demandeId } } })

export const requeteIntervention = (demandeId: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, demandeId, 'intervention'],
    queryFn: async () =>
      (await exiger(api.GET('/api/v1/demandes/{demande_id}/intervention', chemin(demandeId)))) as InterventionClient,
  })

export const requetePhotoReparateur = (demandeId: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, demandeId, 'intervention', 'photo'],
    queryFn: async () =>
      (await exiger(
        api.GET('/api/v1/demandes/{demande_id}/intervention/photo-reparateur', {
          ...chemin(demandeId),
          parseAs: 'blob',
        }),
      )) as Blob,
    // Un Blob ne se sérialise pas en JSON : pas de copie hors ligne.
    meta: { persister: false },
  })

export const requeteRetours = (demandeId: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, demandeId, 'garantie'],
    queryFn: async () =>
      (await exiger(api.GET('/api/v1/demandes/{demande_id}/garantie', chemin(demandeId)))) as RetourClient[],
  })

export function validerTravaux(demandeId: string) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/valider', chemin(demandeId)))
}

export function signalerProbleme(demandeId: string, motif: string) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/litige', { ...chemin(demandeId), body: { motif } }))
}

export function signalerPanneGarantie(demandeId: string, description: string) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/garantie', { ...chemin(demandeId), body: { description } }))
}
