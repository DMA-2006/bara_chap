/**
 * Le suivi du réparateur en route : il partage sa position pendant le trajet, le client et
 * l'équipe la voient sur une carte avec la distance. Le serveur n'en garde que la dernière, et
 * ne montre plus rien une fois les travaux commencés.
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'

export type Suivi = Schema<'Suivi'>
export type NouvellePosition = Schema<'NouvellePosition'>

/** Toutes les 10 s : assez pour voir avancer, sans user la batterie ni le forfait. */
export const RAFRAICHISSEMENT_MS = 10_000
/** Le réparateur renvoie sa position au moins à ce rythme, même immobile (feu rouge, bouchon). */
export const ENVOI_MS = 15_000

export const requeteSuiviDemande = (demandeId: string) =>
  queryOptions({
    queryKey: ['suivi', 'demande', demandeId],
    queryFn: () =>
      exiger(api.GET('/api/v1/demandes/{demande_id}/suivi', { params: { path: { demande_id: demandeId } } })),
    refetchInterval: RAFRAICHISSEMENT_MS,
    refetchIntervalInBackground: false,
  })

const chemin = (id: string) => ({ params: { path: { intervention_id: id } } })

export const cleMonTrajet = (missionId: string) => ['suivi', 'mission', missionId] as const

export const requeteMonTrajet = (missionId: string) =>
  queryOptions({
    queryKey: cleMonTrajet(missionId),
    queryFn: () => exiger(api.GET('/api/v1/moi/interventions/{intervention_id}/trajet', chemin(missionId))),
  })

export const partagerPosition = (missionId: string, position: NouvellePosition) =>
  exiger(api.PUT('/api/v1/moi/interventions/{intervention_id}/trajet', { ...chemin(missionId), body: position }))

export const arreterTrajet = (missionId: string) =>
  exiger(api.POST('/api/v1/moi/interventions/{intervention_id}/trajet/arreter', chemin(missionId)))

export const enRoute = (suivi: Pick<Suivi, 'etat'> | undefined) =>
  suivi?.etat === 'en_route' || suivi?.etat === 'signal_perdu'

/** « à l’instant », « il y a 40 s », « il y a 3 min », « il y a 1 h ». */
export function ilYA(iso: string, maintenant: number = Date.now()): string {
  const secondes = Math.max(0, Math.round((maintenant - new Date(iso).getTime()) / 1000))
  if (secondes < 10) return 'à l’instant'
  if (secondes < 60) return `il y a ${secondes} s`
  const minutes = Math.round(secondes / 60)
  if (minutes < 60) return `il y a ${minutes} min`
  return `il y a ${Math.round(minutes / 60)} h`
}

/** Les initiales d'un nom, pour la pastille du réparateur sur la carte : « Yao Kouassi » → « YK ». */
export function initiales(nom: string | null | undefined): string {
  const mots = (nom ?? '').trim().split(/\s+/).filter(Boolean)
  return (
    mots
      .slice(0, 2)
      .map((m) => m.charAt(0).toUpperCase())
      .join('') || '?'
  )
}
