/**
 * Plus Code (Open Location Code, standard ouvert de Google, licence Apache 2.0) calculé dans le
 * téléphone, sans réseau : l'identifiant court d'un lieu là où les adresses manquent.
 *
 *   plusCode(5.3364, -4.0890)        → « 6CQQ8WP6+HC » (code complet, ≈ 14 m × 14 m)
 *   plusCodeCourt(5.3364, -4.0890)   → « 8WP6+HC »     (sans la zone de ≈ 110 km : à lire avec la commune)
 *   plusCodeAffiche(lat, lng, 'Yopougon') → « 8WP6+HC Yopougon »
 *
 * Le code se copie et se dicte ; il n'ouvre aucune autre application.
 * Algorithme : https://github.com/google/open-location-code/blob/main/docs/specification.md
 */

const ALPHABET = '23456789CFGHJMPQRVWX'
const BASE = 20
const PAIRES = 5
/** 20^3 : nombre de cases de la 5e paire par degré (1/8000 de degré ≈ 14 m). */
const PRECISION = 8000
const SEPARATEUR_APRES = 8

/** Le code complet à 10 caractères (+ séparateur), ex. « 7FG49QCJ+2V ». */
export function plusCode(latitude: number, longitude: number): string {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new RangeError('Coordonnées invalides')
  // Arrondi à 1e-6 avant la troncature : 20.3700625 × 8000 doit donner 162960.5, pas 162960.4999.
  const entier = (valeur: number) => Math.floor(Math.round(valeur * PRECISION * 1e6) / 1e6)
  const latitudeBornee = Math.min(Math.max(latitude, -90), 90)
  let lat = entier(latitudeBornee + 90)
  // Le pôle Nord appartient à la dernière rangée.
  if (lat >= 180 * PRECISION) lat = 180 * PRECISION - 1
  let lng = entier((((longitude + 180) % 360) + 360) % 360)

  // Du chiffre le moins significatif au plus significatif ; chaque paire est « latitude, longitude ».
  let code = ''
  for (let i = 0; i < PAIRES; i++) {
    code = ALPHABET[lat % BASE]! + ALPHABET[lng % BASE]! + code
    lat = Math.floor(lat / BASE)
    lng = Math.floor(lng / BASE)
  }
  return `${code.slice(0, SEPARATEUR_APRES)}+${code.slice(SEPARATEUR_APRES)}`
}

/**
 * Le code sans ses 4 premiers caractères (« 8WP6+HC ») : la zone retirée fait ≈ 110 km de côté,
 * on la retrouve avec la ville ou la commune affichée à côté.
 */
export function plusCodeCourt(latitude: number, longitude: number): string {
  return plusCode(latitude, longitude).slice(4)
}

/** « 8WP6+HC Yopougon » (ou le code court seul sans commune). */
export function plusCodeAffiche(latitude: number, longitude: number, commune?: string | null): string {
  const court = plusCodeCourt(latitude, longitude)
  return commune ? `${court} ${commune}` : court
}
