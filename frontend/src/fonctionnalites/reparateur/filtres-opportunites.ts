/**
 * Recherche et filtres du fil d'opportunités, faits sur le téléphone : le fil est court
 * (besoins ouverts de ses services et zones) et reste lisible hors ligne.
 */
import { METIERS, type Metier, type Urgence } from '@/api/demandes'
import type { Opportunite } from '@/api/opportunites'
import type { Commune } from '@/api/types'
import { aDistance } from '@/lib/geo/distance'
import { COMMUNES } from '@/lib/validation'

export type FiltresOpportunites = {
  texte: string
  metiers: readonly Metier[]
  communes: readonly Commune[]
  urgences: readonly Urgence[]
  /** Distance maximale en km ; `null` : toutes les distances. */
  rayonKm: number | null
}

export const FILTRES_VIDES: FiltresOpportunites = { texte: '', metiers: [], communes: [], urgences: [], rayonKm: null }

/** Les rayons proposés en puces. */
export const RAYONS_KM = [2, 5, 10] as const

/** Minuscules, sans accents ni ponctuation superflue : « Électricité » → « electricite ». */
export function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .trim()
}

function texteCherchable(o: Opportunite): string {
  return normaliser([o.reference, o.description, METIERS[o.metier], o.metier, COMMUNES[o.commune]].join(' '))
}

export function filtresActifs(filtres: FiltresOpportunites): boolean {
  return (
    filtres.texte.trim() !== '' ||
    filtres.metiers.length > 0 ||
    filtres.communes.length > 0 ||
    filtres.urgences.length > 0 ||
    filtres.rayonKm !== null
  )
}

/**
 * Le plus proche d'abord, puis le plus récent ; un besoin sans distance connue passe après.
 * Le back trie déjà ainsi : on retrie pour que le fil gardé hors ligne reste dans l'ordre.
 */
export function trierParDistance<T extends Pick<Opportunite, 'distance_km' | 'cree_le'>>(liste: readonly T[]): T[] {
  return [...liste].sort((a, b) => {
    const da = a.distance_km ?? Number.POSITIVE_INFINITY
    const db = b.distance_km ?? Number.POSITIVE_INFINITY
    return da === db ? b.cree_le.localeCompare(a.cree_le) : da - db
  })
}

/** Un rayon garde les besoins à cette distance ou moins ; une distance inconnue est écartée. */
function dansRayon(o: Opportunite, rayonKm: number | null): boolean {
  if (rayonKm === null) return true
  return o.distance_km !== null && o.distance_km <= rayonKm
}

/**
 * Chaque mot saisi doit apparaître ; dans chaque famille de puces, l'une des valeurs cochées ;
 * le rayon borne la distance. Le résultat est trié du plus proche au plus loin.
 */
export function filtrerOpportunites(liste: readonly Opportunite[], filtres: FiltresOpportunites): Opportunite[] {
  const mots = normaliser(filtres.texte).split(/\s+/).filter(Boolean)
  return trierParDistance(liste).filter((o) => {
    if (!dansRayon(o, filtres.rayonKm)) return false
    if (filtres.metiers.length > 0 && !filtres.metiers.includes(o.metier)) return false
    if (filtres.communes.length > 0 && !filtres.communes.includes(o.commune)) return false
    if (filtres.urgences.length > 0 && !filtres.urgences.includes(o.urgence)) return false
    if (mots.length === 0) return true
    const cherchable = texteCherchable(o)
    return mots.every((mot) => cherchable.includes(mot))
  })
}

/** Les besoins regroupés par commune, la commune du besoin le plus proche d'abord (pour la carte). */
export function grouperParCommune(liste: readonly Opportunite[]): { commune: Commune; opportunites: Opportunite[] }[] {
  const groupes = new Map<Commune, Opportunite[]>()
  for (const o of trierParDistance(liste)) groupes.set(o.commune, [...(groupes.get(o.commune) ?? []), o])
  return [...groupes].map(([commune, opportunites]) => ({ commune, opportunites }))
}

/** Les valeurs présentes dans le fil, pour ne proposer que des puces utiles. */
export function valeursPresentes<C extends 'metier' | 'commune'>(
  liste: readonly Opportunite[],
  champ: C,
): Opportunite[C][] {
  return [...new Set(liste.map((o) => o[champ]))]
}

/** « à 450 m », « à 1,2 km » ; rien si la distance est inconnue. */
export function libelleDistance(km: number | null | undefined): string | undefined {
  if (km === null || km === undefined || !Number.isFinite(km) || km < 0) return undefined
  return aDistance(km)
}

/** « à l'instant », « il y a 12 min », « il y a 3 h », « hier », « il y a 4 j ». */
export function ilYa(iso: string, maintenant: Date = new Date()): string {
  const minutes = Math.max(0, Math.floor((maintenant.getTime() - new Date(iso).getTime()) / 60_000))
  if (minutes < 1) return 'à l’instant'
  if (minutes < 60) return `il y a ${minutes} min`
  const heures = Math.floor(minutes / 60)
  if (heures < 24) return `il y a ${heures} h`
  const jours = Math.floor(heures / 24)
  return jours === 1 ? 'hier' : `il y a ${jours} j`
}
