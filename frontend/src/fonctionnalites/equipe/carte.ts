/**
 * Logique pure des cartes de l'espace équipe : quelles demandes épingler, avec quelle couleur,
 * et la distance connue des prestataires (testée à part, sans carte ni réseau).
 */
import type { Metier, Statut } from '@/api/demandes'
import type { DemandeInterne } from '@/api/equipe'
import { styleMetier } from '@/composants/icones-metiers'
import { deplacer, formaterDistance } from '@/lib/geo/distance'

/** Les demandes « en cours » : reçues et pas encore validées, clôturées, annulées ou refusées. */
export const STATUTS_EN_COURS: ReadonlySet<Statut> = new Set<Statut>([
  'NOUVELLE',
  'EN_QUALIFICATION',
  'DEVIS_ENVOYE',
  'ACCEPTEE',
  'AFFECTEE',
  'EN_COURS',
  'PREUVES_ENVOYEES',
  'EN_LITIGE',
])

export type EpingleDemande = {
  id: string
  latitude: number
  longitude: number
  metier: Metier
  couleur: string
  titre: string
}

/** Une demande en cours dont le lieu est connu devient une épingle de la couleur de son service. */
export function epinglesDemandes(demandes: readonly DemandeInterne[]): EpingleDemande[] {
  return demandes.flatMap((d) =>
    STATUTS_EN_COURS.has(d.statut) && d.latitude !== null && d.longitude !== null
      ? [
          {
            id: d.id,
            latitude: d.latitude,
            longitude: d.longitude,
            metier: d.categorie,
            couleur: styleMetier(d.categorie).teinte,
            titre: `${d.entreprise_nom} · ${d.reference}`,
          },
        ]
      : [],
  )
}

/** Écart entre deux épingles du même lieu, en kilomètres : séparées dès qu'on zoome sur la rue. */
const ECART_KM = 0.03

/**
 * Un même client fait souvent plusieurs demandes au même endroit : leurs épingles se couvriraient
 * exactement et une seule serait cliquable. On les répartit sur un petit cercle autour du lieu.
 */
export function ecarterSuperposees(epingles: readonly EpingleDemande[]): EpingleDemande[] {
  const lieux = new Map<string, EpingleDemande[]>()
  for (const e of epingles) {
    const cle = `${e.latitude.toFixed(4)},${e.longitude.toFixed(4)}`
    lieux.set(cle, [...(lieux.get(cle) ?? []), e])
  }
  return [...lieux.values()].flatMap((groupe) =>
    groupe.length === 1
      ? groupe
      : groupe.map((e, i) => ({ ...e, ...deplacer(e, (360 / groupe.length) * i + 90, ECART_KM) })),
  )
}

/** Les services présents sur la carte, du plus fréquent au moins fréquent (pour la légende). */
export function legendeServices(epingles: readonly EpingleDemande[]): { metier: Metier; nombre: number }[] {
  const comptes = new Map<Metier, number>()
  for (const e of epingles) comptes.set(e.metier, (comptes.get(e.metier) ?? 0) + 1)
  return [...comptes.entries()]
    .map(([metier, nombre]) => ({ metier, nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.metier.localeCompare(b.metier))
}

/** Combien de demandes en cours n'ont pas de point GPS (affiché sous la carte). */
export function sansPosition(demandes: readonly DemandeInterne[]): number {
  return demandes.filter((d) => STATUTS_EN_COURS.has(d.statut) && (d.latitude === null || d.longitude === null)).length
}

export type DistanceConnue = { km: number; approx: boolean }

/**
 * Index « id du prestataire → distance » à partir de l'annuaire interrogé depuis le lieu de la
 * demande (positions arrondies côté back : la distance est toujours indicative). `origineApprox` :
 * la demande n'a pas de point GPS, on est parti du centre de sa commune.
 */
export function indexDistances(
  prestataires: readonly { id: string; distance_km: number | null; distance_approx: boolean }[],
  origineApprox = false,
): Map<string, DistanceConnue> {
  const index = new Map<string, DistanceConnue>()
  for (const p of prestataires) {
    if (p.distance_km !== null) index.set(p.id, { km: p.distance_km, approx: p.distance_approx || origineApprox })
  }
  return index
}

/** « 850 m », « 3,2 km », « ≈ 12 km » (depuis le centre de sa commune). */
export function libelleDistance({ km, approx }: DistanceConnue): string {
  const texte = formaterDistance(km)
  return approx ? `≈ ${texte}` : texte
}
