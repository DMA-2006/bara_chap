/**
 * Distances et directions, calculées dans le téléphone (aucun service externe).
 *
 *   distanceKm(a, b)          → kilomètres à vol d'oiseau (Haversine, Terre sphérique de 6 371 km)
 *   cap(a, b)                 → direction de b vue depuis a, en degrés depuis le nord (0–360, sens horaire)
 *   formaterDistance(km)      → « 450 m », « 2,3 km », « 12 km » (arrondis lisibles)
 *   aDistance(km)             → « à 450 m », « à 2,3 km »
 *   pointCardinal(degres)     → « nord », « nord-est »… (pour un libellé ou un aria-label)
 *   deplacer(a, cap, km)      → le point atteint en partant de a (sert aux tests et aux démos)
 *
 * `PointGeo` = `{ latitude, longitude }` en degrés décimaux, comme l'API.
 */

export type PointGeo = { latitude: number; longitude: number }

const RAYON_TERRE_KM = 6371
const rad = (degres: number) => (degres * Math.PI) / 180
const deg = (radians: number) => (radians * 180) / Math.PI

/** Distance à vol d'oiseau, en kilomètres. */
export function distanceKm(a: PointGeo, b: PointGeo): number {
  const dLat = rad(b.latitude - a.latitude)
  const dLng = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2
  return 2 * RAYON_TERRE_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Le cap initial de a vers b, en degrés depuis le nord géographique (0 = nord, 90 = est). */
export function cap(a: PointGeo, b: PointGeo): number {
  const phi1 = rad(a.latitude)
  const phi2 = rad(b.latitude)
  const dLng = rad(b.longitude - a.longitude)
  const y = Math.sin(dLng) * Math.cos(phi2)
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLng)
  return normaliserAngle(deg(Math.atan2(y, x)))
}

/** Un angle ramené dans [0, 360). */
export function normaliserAngle(degres: number): number {
  const reste = degres % 360
  return reste < 0 ? reste + 360 : reste === 0 ? 0 : reste
}

const unChiffre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

/**
 * Une distance lisible : mètres arrondis à 10 m sous 1 km (« 450 m », 50 m au moins), une
 * décimale jusqu'à 10 km (« 2,3 km »), puis le kilomètre entier (« 12 km »).
 */
export function formaterDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return ''
  if (km < 0.995) return `${Math.max(50, Math.round((km * 1000) / 10) * 10)} m`
  if (km < 9.95) return `${unChiffre.format(Math.round(km * 10) / 10)} km`
  return `${Math.round(km)} km`
}

/** « à 450 m », « à 2,3 km ». */
export const aDistance = (km: number) => `à ${formaterDistance(km)}`

const CARDINAUX = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'] as const

/** Le point cardinal le plus proche d'un cap (8 directions). */
export function pointCardinal(degres: number): (typeof CARDINAUX)[number] {
  return CARDINAUX[Math.round(normaliserAngle(degres) / 45) % 8]!
}

/** « Vers le nord », « Vers l’est »… */
export function versLe(degres: number): string {
  const point = pointCardinal(degres)
  return /^[eo]/.test(point) ? `Vers l’${point}` : `Vers le ${point}`
}

/** Le point atteint en partant de `depart` dans la direction `capDegres`, après `km` kilomètres. */
export function deplacer(depart: PointGeo, capDegres: number, km: number): PointGeo {
  const delta = km / RAYON_TERRE_KM
  const theta = rad(capDegres)
  const phi1 = rad(depart.latitude)
  const lambda1 = rad(depart.longitude)
  const phi2 = Math.asin(Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta))
  const lambda2 =
    lambda1 +
    Math.atan2(Math.sin(theta) * Math.sin(delta) * Math.cos(phi1), Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2))
  return { latitude: deg(phi2), longitude: deg(lambda2) }
}
