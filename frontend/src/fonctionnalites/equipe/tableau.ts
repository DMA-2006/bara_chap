/** Aides du tableau de bord de l'équipe (logique pure, testée à part). */

export type Periode = 'aujourdhui' | 'semaine' | 'avant'

export const LIBELLES_PERIODE: Readonly<Record<Periode, string>> = {
  aujourdhui: 'Aujourd’hui',
  semaine: 'Cette semaine',
  avant: 'Plus tôt',
}

const JOUR = 24 * 60 * 60 * 1000

/** Abidjan est à UTC+0 toute l'année : le jour civil se lit en UTC. */
function debutDuJour(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

/** Aujourd'hui, les 7 derniers jours, ou plus tôt. */
export function periode(iso: string, maintenant: Date = new Date()): Periode {
  const jour = debutDuJour(new Date(iso))
  const aujourdhui = debutDuJour(maintenant)
  if (jour >= aujourdhui) return 'aujourdhui'
  if (jour > aujourdhui - 7 * JOUR) return 'semaine'
  return 'avant'
}

/** Regroupe des éléments déjà triés (plus récents d'abord) par période, sans groupe vide. */
export function grouperParPeriode<T>(
  elements: readonly T[],
  date: (element: T) => string,
  maintenant: Date = new Date(),
): { periode: Periode; elements: T[] }[] {
  const groupes = new Map<Periode, T[]>()
  for (const element of elements) {
    const cle = periode(date(element), maintenant)
    groupes.set(cle, [...(groupes.get(cle) ?? []), element])
  }
  return (['aujourdhui', 'semaine', 'avant'] as const)
    .filter((p) => groupes.has(p))
    .map((p) => ({ periode: p, elements: groupes.get(p) ?? [] }))
}

/** « 100+ » quand la liste a atteint le plafond d'une page du back. */
export function compte(nombre: number | undefined, plafond: number): string {
  if (nombre === undefined) return '…'
  return nombre >= plafond ? `${plafond}+` : String(nombre)
}
