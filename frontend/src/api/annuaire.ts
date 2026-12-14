/**
 * Annuaire des prestataires (côté client) : recherche paginée, profil public, photos.
 * Seuls les prestataires validés par BARA'CHAP et actifs y figurent (règle du back).
 *
 * Géolocalisation : avec `autour` ({ latitude, longitude }), le back trie du plus proche au plus
 * loin et donne `distance_km` ; `position_approx` est arrondie (≈ 110 m) ou, si
 * `distance_approx`, le centre de la première commune du prestataire. Jamais la position exacte.
 */
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Metier } from '@/api/demandes'
import type { Commune, Schema } from '@/api/types'
import type { PointGeo } from '@/lib/geo/distance'

export type PrestataireResume = Schema<'PrestataireResume'>
export type PrestataireProfil = Schema<'PrestataireProfil'>
export type Plage = Schema<'Plage'>
export type Jour = Schema<'Jour'>
export type PhotoRealisation = Schema<'PhotoLue'>

/** Taille d'une page de l'annuaire : « Voir plus » en charge une autre. */
export const PAR_PAGE = 20

export type FiltresAnnuaire = {
  q?: string | undefined
  metier?: Metier | undefined
  commune?: Commune | undefined
  /** Voir les pros de partout, pas seulement ceux de la commune détectée. */
  partout?: boolean | undefined
}

/** Coordonnées arrondies à 3 décimales (≈ 110 m) : un GPS qui tremble ne relance rien. */
const arrondi = (p: PointGeo | null | undefined) =>
  p ? { lat: Math.round(p.latitude * 1000) / 1000, lng: Math.round(p.longitude * 1000) / 1000 } : null

export const requeteAnnuaire = ({ q: saisie, metier, commune }: FiltresAnnuaire, autour?: PointGeo | null) => {
  const q = saisie?.trim()
  const position = arrondi(autour)
  return infiniteQueryOptions({
    queryKey: ['annuaire', { q: q ?? '', metier: metier ?? null, commune: commune ?? null, position }],
    queryFn: ({ pageParam }) =>
      exiger(
        api.GET('/api/v1/prestataires', {
          params: {
            query: {
              ...(q ? { q } : {}),
              ...(metier ? { metier } : {}),
              ...(commune ? { commune } : {}),
              ...(position ?? {}),
              limite: PAR_PAGE,
              decalage: pageParam,
            },
          },
        }),
      ),
    initialPageParam: 0,
    // Le back ne donne pas de total : une page pleine laisse supposer une suite.
    getNextPageParam: (derniere, pages) => (derniere.length === PAR_PAGE ? pages.length * PAR_PAGE : undefined),
  })
}

/** Rayon le plus large du radar : au-delà, on n'est plus « autour de moi ». */
export const RAYON_MAX_KM = 30

/**
 * Les pros autour d'un point, du plus proche au plus loin (radar, « Pros près de vous ») :
 * une seule page de `limite` (50 au plus), dans `rayon_km` (30 par défaut).
 */
export const requeteAutour = (
  autour: PointGeo,
  {
    metier,
    rayon_km = RAYON_MAX_KM,
    limite = 50,
  }: { metier?: Metier | undefined; rayon_km?: number; limite?: number } = {},
) => {
  const position = arrondi(autour)!
  return queryOptions({
    queryKey: ['annuaire', 'autour', position, metier ?? null, rayon_km, limite],
    queryFn: () =>
      exiger(
        api.GET('/api/v1/prestataires', {
          params: { query: { ...position, rayon_km, limite, ...(metier ? { metier } : {}) } },
        }),
      ),
  })
}

export const requetePrestataire = (id: string, autour?: PointGeo | null) => {
  const position = arrondi(autour)
  return queryOptions({
    queryKey: ['annuaire', 'profil', id, position],
    queryFn: () =>
      exiger(
        api.GET('/api/v1/prestataires/{prestataire_id}', {
          params: { path: { prestataire_id: id }, ...(position ? { query: position } : {}) },
        }),
      ),
  })
}

/** Chemins d'images protégées, à lire avec `useImageProtegee`. */
export const cheminPhotoPrestataire = (p: Pick<PrestataireResume, 'id' | 'a_photo'>) =>
  p.a_photo ? `/api/v1/prestataires/${p.id}/photo` : null

export const cheminRealisation = (prestataireId: string, photoId: string) =>
  `/api/v1/prestataires/${prestataireId}/realisations/${photoId}`

export type Badge = 'email_confirme' | 'photo' | 'telephone' | 'reference' | 'valide'

export const BADGES: Readonly<Record<Badge, string>> = {
  valide: 'Validé par BARA’CHAP',
  email_confirme: 'E-mail confirmé',
  telephone: 'Téléphone renseigné',
  photo: 'Photo de profil',
  reference: 'Référence fournie',
}

/** Les badges connus, dans l'ordre d'importance (un badge inconnu du front est ignoré). */
export function badgesConnus(badges: readonly string[]): Badge[] {
  return (Object.keys(BADGES) as Badge[]).filter((b) => badges.includes(b))
}
