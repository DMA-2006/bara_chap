/**
 * Géolocalisation côté API (calculs du back, sans service externe ni clé) :
 *
 *   requeteCommuneProche({ latitude, longitude })  → queryOptions de GET /geo/commune (public)
 *     données : { commune, libelle, ville, distance_km, dans_le_pays }
 *   enregistrerMaPosition({ latitude, longitude, precision_m? })  → PUT /moi/position (prestataire)
 *     → MaPosition ; 422 `position_hors_pays` hors de Côte d'Ivoire.
 *
 * Les coordonnées de la clé de cache sont arrondies à 3 décimales (≈ 110 m) : un GPS qui bouge
 * de quelques mètres ne relance pas la requête.
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'
import type { PointGeo } from '@/lib/geo/distance'

export type CommuneProche = Schema<'CommuneProche'>
export type MaPosition = Schema<'MaPosition'>
export type NouvellePosition = Schema<'NouvellePosition'>
export type PositionApprox = Schema<'PositionApprox'>

const arrondi = (valeur: number) => Math.round(valeur * 1000) / 1000

export const requeteCommuneProche = (point: PointGeo) => {
  const lat = arrondi(point.latitude)
  const lng = arrondi(point.longitude)
  return queryOptions({
    queryKey: ['geo', 'commune', lat, lng],
    queryFn: () => exiger(api.GET('/api/v1/geo/commune', { params: { query: { lat, lng } } })),
    // Les centres des communes ne bougent pas.
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export const enregistrerMaPosition = (position: NouvellePosition) =>
  exiger(api.PUT('/api/v1/moi/position', { body: position }))
