/**
 * Le chemin par la route entre deux points (GET /itineraire), calculé sur nos serveurs. Les
 * points sont arrondis à ~10 m dans la clé : un téléphone qui bouge d'un mètre ne relance pas
 * le calcul.
 */
import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'
import type { PointGeo } from '@/lib/geo/distance'

export type Itineraire = Schema<'Itineraire'>

const arrondi = (p: PointGeo) => [Number(p.latitude.toFixed(4)), Number(p.longitude.toFixed(4))] as const

export const requeteItineraire = (depart: PointGeo | null, arrivee: PointGeo | null) => {
  const a = depart ? arrondi(depart) : null
  const b = arrivee ? arrondi(arrivee) : null
  return queryOptions({
    queryKey: ['itineraire', a, b],
    queryFn: () => {
      if (!a || !b) throw new Error('Départ ou arrivée inconnus')
      const query = { depart_latitude: a[0], depart_longitude: a[1], arrivee_latitude: b[0], arrivee_longitude: b[1] }
      return exiger(api.GET('/api/v1/itineraire', { params: { query } }))
    },
    enabled: Boolean(a && b),
    staleTime: 5 * 60_000,
    // Pendant le recalcul, l'ancien chemin reste affiché (pas de clignotement).
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** « 12 min », « 1 h 05 ». */
export function formaterDuree(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const heures = Math.floor(minutes / 60)
  return `${heures} h ${String(minutes % 60).padStart(2, '0')}`
}
