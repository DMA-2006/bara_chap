/**
 * Le calcul du radar, sans React : où dessiner chaque pro (cap et distance réels depuis
 * « Vous »), quels paliers de rayon parcourir, quel rayon retenir pour les résultats.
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

/** Les paliers du balayage : 1 km, 3 km, 5 km… élargis seulement s'il le faut. */
export const PALIERS: readonly Rayon[] = RAYONS

/** Diamètre du cercle du radar, en part du petit côté de son cadre (voir `.radar-cercle`). */
export const PART_CERCLE = 0.88

/** Le zoom de carte (Web Mercator) où `rayon_km` de part et d'autre remplit `diametrePx`. */
export function zoomPourRayon(rayon_km: number, latitude: number, diametrePx: number): number {
  const metresParPixel = (2000 * rayon_km) / Math.max(1, diametrePx)
  return Math.min(19, Math.log2((156_543.033_92 * Math.cos((latitude * Math.PI) / 180)) / metresParPixel))
}

/** Nombre de pros à trouver avant de s'arrêter d'élargir. */
export const MINIMUM_TROUVES = 3

/**
 * Le plus petit rayon (au moins 5 km, pour que le balayage montre 1, 3, 5) qui contient
 * `minimum` pros ; « toute la ville » sinon.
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

export type PlaceRadar = {
  /** Position dans le cadran, de -1 (gauche / haut) à 1 (droite / bas). */
  x: number
  y: number
  /** Distance au centre, de 0 à 1 (fraction du rayon affiché). */
  r: number
  /** Cap depuis le nord, en degrés (haut de l'écran = nord). */
  cap: number
  /** Le pro est au-delà du rayon affiché (dessiné au bord, à peine visible). */
  dehors: boolean
}

/**
 * Où dessiner `point` vu depuis `origine` sur un radar de `rayonAfficheKm` : angle = cap réel,
 * distance proportionnelle. Un pro tout près n'est pas caché sous « Vous » (`min`), un pro au
 * bord ne déborde pas du cercle (`max`).
 */
export function placerSurRadar(
  origine: PointGeo,
  point: PointGeo,
  rayonAfficheKm: number,
  { min = 0.16, max = 0.9 }: { min?: number; max?: number } = {},
): PlaceRadar {
  const km = distanceKm(origine, point)
  const direction = cap(origine, point)
  const brut = rayonAfficheKm > 0 ? km / rayonAfficheKm : 1
  const dehors = brut > 1
  const r = Math.min(max, Math.max(min, min + brut * (max - min)))
  const angle = (direction * Math.PI) / 180
  return { x: Math.sin(angle) * r, y: -Math.cos(angle) * r, r, cap: direction, dehors }
}

/**
 * Écarte les points qui se recouvrent (même quartier, même centre de commune) en les décalant
 * le long de leur cercle : la distance au centre, elle, reste juste.
 */
export function ecarter(places: readonly PlaceRadar[], ecartMin = 0.2): PlaceRadar[] {
  const posees: PlaceRadar[] = []
  for (const place of places) {
    let actuelle = place
    for (let essai = 1; essai <= 12; essai++) {
      const libre = posees.every((p) => Math.hypot(p.x - actuelle.x, p.y - actuelle.y) >= ecartMin)
      if (libre) break
      // De part et d'autre du cap réel : +15°, -15°, +30°, -30°…
      const pas = Math.ceil(essai / 2) * 15 * (essai % 2 === 1 ? 1 : -1)
      const angle = ((place.cap + pas) * Math.PI) / 180
      actuelle = { ...place, x: Math.sin(angle) * place.r, y: -Math.cos(angle) * place.r }
    }
    posees.push(actuelle)
  }
  return posees
}
