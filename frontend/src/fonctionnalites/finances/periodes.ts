/**
 * Regrouper des mouvements d'argent par mois (« Ce mois-ci », « Novembre 2026 »…), avec le
 * total de chaque groupe. Commun aux écrans du prestataire, du client et de l'équipe.
 */

const FUSEAU = 'Africa/Abidjan'

const moisAnnee = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: FUSEAU })
const cleMois = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: FUSEAU })
const jourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: FUSEAU })
const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

/**
 * « 25 000 » : le nombre seul, l'unité est affichée à part (`Montant`). L'espace fine insécable
 * d'Intl n'existe pas dans la police : on la remplace par une espace insécable ordinaire.
 */
export const formaterNombre = (montant: number): string => nombre.format(montant).replace(/\u202f/g, '\u00a0')

/** « 12 déc. » */
export const formaterJourCourt = (iso: string): string => jourCourt.format(new Date(iso))

/** « 2026-12 » : la clé de tri et de regroupement d'une date. */
export const moisDe = (iso: string): string => cleMois.format(new Date(iso)).slice(0, 7)

/** « Ce mois-ci », « Le mois dernier », sinon « Octobre 2026 ». */
export function libelleMois(cle: string, maintenant: Date = new Date()): string {
  const courant = moisDe(maintenant.toISOString())
  const [annee = 0, mois = 1] = courant.split('-').map(Number)
  const precedent = mois === 1 ? `${annee - 1}-12` : `${annee}-${String(mois - 1).padStart(2, '0')}`
  if (cle === courant) return 'Ce mois-ci'
  if (cle === precedent) return 'Le mois dernier'
  const texte = moisAnnee.format(new Date(`${cle}-15T12:00:00Z`))
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

export type Groupe<T> = { cle: string; titre: string; elements: T[]; total: number }

/**
 * Regroupe par mois, le plus récent d'abord ; dans un groupe, l'ordre reçu est gardé.
 * `montant` donne la contribution signée de chaque élément au total du groupe.
 */
export function grouperParMois<T>(
  elements: readonly T[],
  dateDe: (element: T) => string,
  montant: (element: T) => number,
  maintenant: Date = new Date(),
): Groupe<T>[] {
  const groupes = new Map<string, Groupe<T>>()
  for (const element of elements) {
    const cle = moisDe(dateDe(element))
    const groupe = groupes.get(cle) ?? { cle, titre: libelleMois(cle, maintenant), elements: [], total: 0 }
    groupe.elements.push(element)
    groupe.total += montant(element)
    groupes.set(cle, groupe)
  }
  return [...groupes.values()].sort((a, b) => b.cle.localeCompare(a.cle))
}
