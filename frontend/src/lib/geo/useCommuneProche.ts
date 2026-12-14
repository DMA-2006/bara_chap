/**
 * useCommuneProche(lat, lng) — la commune dont le centre est le plus proche (GET /geo/commune).
 *
 *   const { commune, libelle, ville, dansLePays, chargement } = useCommuneProche(point?.latitude, point?.longitude)
 *
 * Tant que le back n'a pas répondu (ou sans réseau), `commune` et `libelle` viennent du calcul
 * local (`centres-communes.ts`, même table que le back) : on affiche toujours quelque chose.
 * `dansLePays` est null tant que le back n'a pas répondu. Sans coordonnées, tout est null.
 */
import { useQuery } from '@tanstack/react-query'

import { requeteCommuneProche } from '@/api/geo'
import type { Commune } from '@/api/types'
import { COMMUNES } from '@/lib/validation'

import { communeLaPlusProche } from './centres-communes'

export type CommuneDetectee = {
  commune: Commune | null
  /** « Yopougon » (sans le préfixe « Abidjan · »). */
  libelle: string | null
  ville: string | null
  dansLePays: boolean | null
  chargement: boolean
}

/** « Abidjan · Yopougon » → « Yopougon ». */
export const libelleCommune = (commune: Commune) => COMMUNES[commune].replace(/^Abidjan · /, '')

export function useCommuneProche(lat: number | null | undefined, lng: number | null | undefined): CommuneDetectee {
  const connu = typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
  const { data, isPending } = useQuery({
    ...requeteCommuneProche({ latitude: connu ? lat : 0, longitude: connu ? lng : 0 }),
    enabled: connu,
  })
  if (!connu) return { commune: null, libelle: null, ville: null, dansLePays: null, chargement: false }
  if (data) {
    return {
      commune: data.commune,
      libelle: data.libelle,
      ville: data.ville,
      dansLePays: data.dans_le_pays,
      chargement: false,
    }
  }
  const locale = communeLaPlusProche({ latitude: lat, longitude: lng })
  return { commune: locale, libelle: libelleCommune(locale), ville: null, dansLePays: null, chargement: isPending }
}
