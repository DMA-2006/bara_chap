/**
 * Le calcul du radar, sans React : où dessiner chaque pro (cap et distance réels depuis
 * « Vous »), quel rayon retenir pour les résultats, quelle échelle donner au cercle.
 */
import { cap, distanceKm, type PointGeo } from '@/lib/geo/distance'

/** Les rayons proposés en puces ; `ville` = toute la ville (30 km autour de soi). */
export const RAYONS = ['1', '3', '5', '10', 'ville'] as const
export type Rayon = (typeof RAYONS)[number]

export const LIBELLES_RAYON: Readonly<Record<Rayon, string>> = {
  '1': '1 km',
  '3': '3 km',
  '5': '5 km',
  '10': '10 km',
  ville: 'Toute la ville',
}

export const rayonKm = (rayon: Rayon): number => (rayon === 'ville' ? 30 : Number(rayon))

/** Nombre de pros à trouver avant de s'arrêter d'élargir. */
export const MINIMUM_TROUVES = 3

/**
 * Le plus petit rayon (au moins 5 km : 1 ou 3 km laisseraient presque toujours la liste vide)
 * qui contient `minimum` pros ; « toute la ville » sinon.
 */
export function rayonFinal(distances: readonly (number | null)[], minimum = MINIMUM_TROUVES): Rayon {
  const connues = distances.filter((d): d is number => d !== null)
  // Moins de `minimum` pros en tout : on attend de les avoir tous.
  const attendus = Math.min(minimum, connues.length)
  if (attendus === 0) return 'ville'
  for (const rayon of ['5', '10'] as const) {
    if (connues.filter((d) => d <= rayonKm(rayon)).length >= attendus) return rayon
  }
  return 'ville'
}

/** Des bords de cercle « ronds » à lire : 5, 10, 15, 20, 30 km. */
const ECHELLES_KM = [1, 2, 3, 5, 10, 15, 20, 30] as const

/**
 * Ce que couvre le bord du cercle, en km : le rayon retenu ; pour « toute la ville », juste
 * assez pour le pro le plus loin (un cercle de 30 km tasserait tout le monde au centre).
 */
export function echelleRadar(rayon: Rayon, distances: readonly (number | null)[]): number {
  if (rayon !== 'ville') return rayonKm(rayon)
  const loin = Math.max(0, ...distances.filter((d): d is number => d !== null && d <= rayonKm('ville')))
  const voulu = loin * 1.1
  return ECHELLES_KM.find((e) => e >= voulu) ?? rayonKm('ville')
}

/** Le bord du cercle, écrit : « 20 km ». */
export const formaterEchelle = (km: number) => `${km} km`

export type PlaceRadar = {
  /** Position dans le cadran, de -1 (gauche / haut) à 1 (droite / bas). */
  x: number
  y: number
  /** Distance au centre, de 0 à 1 (fraction du rayon affiché). */
  r: number
  /** Cap depuis le nord, en degrés (haut de l'écran = nord). */
  cap: number
  /** Le pro est au-delà du rayon affiché (dessiné au bord). */
  dehors: boolean
}

/** Bornes par défaut : un pro tout près n'est pas caché sous « Vous », ni coupé au bord. */
export const BORNES_RADAR = { min: 0.36, max: 0.86 } as const

function placer(r: number, direction: number, dehors: boolean): PlaceRadar {
  const angle = (direction * Math.PI) / 180
  return { x: Math.sin(angle) * r, y: -Math.cos(angle) * r, r, cap: direction, dehors }
}

/**
 * `brut` (distance / rayon affiché) ramené entre `min` et `max`, en racine carrée : l'ordre des
 * distances est gardé, mais les pros proches ne s'entassent pas autour de « Vous ».
 */
const echelonner = (brut: number, min: number, max: number) =>
  min + Math.sqrt(Math.min(1, Math.max(0, brut))) * (max - min)

/**
 * Où dessiner `point` vu depuis `origine` sur un radar de `rayonAfficheKm` : angle = cap réel,
 * distance à l'échelle (voir `echelonner`), entre `min` et `max`.
 */
export function placerSurRadar(
  origine: PointGeo,
  point: PointGeo,
  rayonAfficheKm: number,
  { min = BORNES_RADAR.min, max = BORNES_RADAR.max }: { min?: number; max?: number } = {},
): PlaceRadar {
  const brut = rayonAfficheKm > 0 ? distanceKm(origine, point) / rayonAfficheKm : 1
  return placer(echelonner(brut, min, max), cap(origine, point), brut > 1)
}

/** Un cap stable tiré de l'identifiant : un pro sans position garde toujours la même place. */
export function capDepuisId(id: string): number {
  let somme = 0
  for (const caractere of id) somme = (somme * 31 + caractere.charCodeAt(0)) >>> 0
  return somme % 360
}

/**
 * Écarte les points qui se recouvrent (même quartier, même centre de commune) en les décalant
 * le long de leur cercle : la distance au centre, elle, reste juste.
 */
export function ecarter(places: readonly PlaceRadar[], ecartMin = 0.3): PlaceRadar[] {
  const posees: PlaceRadar[] = []
  for (const place of places) {
    let actuelle = place
    for (let essai = 1; essai <= 23; essai++) {
      const libre = posees.every((p) => Math.hypot(p.x - actuelle.x, p.y - actuelle.y) >= ecartMin)
      if (libre) break
      // De part et d'autre du cap réel : +15°, -15°, +30°, -30°…
      const pas = Math.ceil(essai / 2) * 15 * (essai % 2 === 1 ? 1 : -1)
      actuelle = { ...placer(place.r, place.cap + pas, place.dehors), cap: place.cap }
    }
    posees.push(actuelle)
  }
  return posees
}

type ProPlacable = {
  id: string
  distance_km: number | null
  position_approx?: PointGeo | null | undefined
}

/**
 * La place de chaque pro sur un radar de `echelleKm` autour de `origine` : à sa position
 * (arrondie) si on la connaît, sinon à sa distance, sur un cap tiré de son identifiant.
 */
export function placerPros(
  origine: PointGeo,
  pros: readonly ProPlacable[],
  echelleKm: number,
): ReadonlyMap<string, PlaceRadar> {
  const { min, max } = BORNES_RADAR
  const places = pros.map((p) =>
    p.position_approx
      ? placerSurRadar(origine, p.position_approx, echelleKm)
      : placer(echelonner((p.distance_km ?? echelleKm) / echelleKm, min, max), capDepuisId(p.id), false),
  )
  const ecartees = ecarter(places)
  return new Map(pros.map((p, i) => [p.id, ecartees[i]!]))
}
