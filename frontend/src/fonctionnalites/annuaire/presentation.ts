/** Petits textes communs à la carte et au profil d'un prestataire. */
import type { Metier } from '@/api/demandes'
import { METIERS } from '@/api/demandes'
import type { Commune } from '@/api/types'
import { aDistance, formaterDistance } from '@/lib/geo/distance'
import { COMMUNES } from '@/lib/validation'

const moisAnnee = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'Africa/Abidjan' })

/** « Membre depuis mars 2025 ». */
export const membreDepuis = (iso: string) => `Membre depuis ${moisAnnee.format(new Date(iso))}`

export const missions = (n: number) =>
  n === 0 ? 'Nouveau sur BARA’CHAP' : `${n} mission${n > 1 ? 's' : ''} réalisée${n > 1 ? 's' : ''}`

export const services = (metiers: readonly Metier[]) => metiers.map((m) => METIERS[m]).join(' · ')

/** « Cocody, Marcory +2 » : les communes d'Abidjan sans le préfixe « Abidjan · ». */
export function villes(communes: readonly Commune[], max = 2): string {
  const noms = communes.map((c) => COMMUNES[c].replace(/^Abidjan · /, ''))
  const reste = noms.length - max
  return reste > 0 ? `${noms.slice(0, max).join(', ')} +${reste}` : noms.join(', ')
}

/**
 * La distance d'un pro telle qu'on l'affiche : « à 800 m », ou « ≈ 2,3 km » si elle part du
 * centre de sa commune (`distance_approx`). Null sans position connue.
 */
export function distancePrestataire(p: { distance_km: number | null; distance_approx: boolean }): string | null {
  if (p.distance_km === null) return null
  return p.distance_approx ? `≈ ${formaterDistance(p.distance_km)}` : aDistance(p.distance_km)
}

/** Le service affiché d'un pro : celui qu'on cherche s'il le fait, sinon son premier. */
export const metierAffiche = (metiers: readonly Metier[], cherche?: Metier | null): Metier =>
  cherche && metiers.includes(cherche) ? cherche : (metiers[0] ?? 'autre')
