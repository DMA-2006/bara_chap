/**
 * La logique de la pagination (le composant est dans `pagination.tsx`).
 *
 * Deux façons de parcourir une même liste, choisies selon l'écran :
 * - « progressif » (téléphone) : les `page × taille` premiers éléments, et la suite arrive au
 *   défilement (ou au bouton « Voir plus ») ;
 * - « numeros » (ordinateur) : une page à la fois, numérotée.
 * La page vit dans l'adresse (`?page=3`) : le retour arrière retrouve la même position.
 *
 *   const { tranche, mode } = usePagination(resultats, filtres.page)
 *   tranche.elements.map(...)
 *   <Pagination tranche={tranche} mode={mode} surPage={(page) => changer({ page })} />
 */
import { useSyncExternalStore } from 'react'

export const TAILLE_PAGE = 20

export type ModePagination = 'progressif' | 'numeros'

export type Tranche<T> = {
  elements: T[]
  /** Page courante, ramenée entre 1 et `pages`. */
  page: number
  pages: number
  /** Rang (à partir de 1) du premier et du dernier élément affichés ; 0 si la liste est vide. */
  debut: number
  fin: number
  total: number
  /** Vrai s'il reste des éléments après ceux affichés. */
  suite: boolean
}

/** Découpe une liste : une page seule (`numeros`) ou toutes les pages jusqu'à `page` (`progressif`). */
export function trancher<T>(
  liste: readonly T[],
  page: number,
  taille: number = TAILLE_PAGE,
  mode: ModePagination = 'numeros',
): Tranche<T> {
  const total = liste.length
  const pages = Math.max(1, Math.ceil(total / taille))
  const courante = Math.min(Math.max(1, Math.floor(page) || 1), pages)
  const fin = Math.min(total, courante * taille)
  const debut = total === 0 ? 0 : mode === 'progressif' ? 1 : (courante - 1) * taille + 1
  return {
    elements: liste.slice(Math.max(0, debut - 1), fin),
    page: courante,
    pages,
    debut,
    fin,
    total,
    suite: fin < total,
  }
}

/** Les numéros à montrer : toujours le premier et le dernier, la page et ses voisines, « … » entre. */
export function numerosVisibles(page: number, pages: number, voisins = 1): (number | 'ellipse')[] {
  const garder = new Set([1, pages])
  for (let n = page - voisins; n <= page + voisins; n++) if (n >= 1 && n <= pages) garder.add(n)
  // Près d'un bout, on montre une page de plus plutôt qu'un « … » qui ne cache qu'un numéro.
  const tries = [...garder].sort((a, b) => a - b)
  const resultat: (number | 'ellipse')[] = []
  tries.forEach((n, i) => {
    const precedent = tries[i - 1]
    if (precedent !== undefined && n - precedent === 2) resultat.push(precedent + 1)
    else if (precedent !== undefined && n - precedent > 2) resultat.push('ellipse')
    resultat.push(n)
  })
  return resultat
}

/** « 21–40 sur 87 » ; « 87 » seul quand tout tient sur une page. */
export function libellePlage({ debut, fin, total }: Pick<Tranche<unknown>, 'debut' | 'fin' | 'total'>): string {
  if (total === 0) return '0'
  if (debut === 1 && fin === total) return String(total)
  return `${debut}–${fin} sur ${total}`
}

/** Lit `?page=` dans l'adresse : un entier ≥ 2, sinon rien (la page 1 n'apparaît pas). */
export function lirePage(valeur: unknown): number | undefined {
  const nombre = typeof valeur === 'number' ? valeur : typeof valeur === 'string' ? Number(valeur) : NaN
  return Number.isInteger(nombre) && nombre >= 2 && nombre <= 10_000 ? nombre : undefined
}

/** Ce qu'on range dans l'adresse : rien pour la page 1. */
export const pageAdresse = (page: number): number | undefined => (page > 1 ? page : undefined)

const REQUETE_LARGE = '(min-width: 1024px)'

function abonner(rappel: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const requete = window.matchMedia(REQUETE_LARGE)
  requete.addEventListener('change', rappel)
  return () => requete.removeEventListener('change', rappel)
}

const estLarge = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(REQUETE_LARGE).matches)

/** Ordinateur (≥ 1024 px) : pages numérotées ; plus étroit : chargement progressif. */
export function useModePagination(): ModePagination {
  return useSyncExternalStore(abonner, estLarge, () => false) ? 'numeros' : 'progressif'
}

export function usePagination<T>(liste: readonly T[], page: number | undefined, taille: number = TAILLE_PAGE) {
  const mode = useModePagination()
  return { mode, tranche: trancher(liste, page ?? 1, taille, mode) }
}
