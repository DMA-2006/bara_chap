/**
 * Échelles et tracés des graphiques cartésiens (bougies, courbes) : calculs purs, testés à part.
 */
import type { Point } from './geometrie'

const arrondi = (n: number) => Math.round(n * 100) / 100

/**
 * Un maximum « rond » au-dessus de `max` (1, 2, 2,5 ou 5 × 10ⁿ) et ses graduations régulières :
 * des repères qu'on lit sans effort (0, 250 000, 500 000…). Au moins 1.
 */
export function graduations(max: number, nombre = 4): { haut: number; pas: number; valeurs: number[] } {
  const brut = Math.max(1, max) / nombre
  const puissance = 10 ** Math.floor(Math.log10(brut))
  const pas = [1, 2, 2.5, 5, 10].map((m) => m * puissance).find((p) => p >= brut) ?? 10 * puissance
  const haut = pas * Math.ceil(Math.max(1, max) / pas)
  const valeurs = Array.from({ length: Math.round(haut / pas) + 1 }, (_, i) => arrondi(i * pas))
  return { haut, pas, valeurs }
}

/** La position verticale d'une valeur : `bas` pour 0, `haut` pour `max` (axe vers le haut). */
export function versY(valeur: number, max: number, haut: number, bas: number): number {
  if (!(max > 0)) return bas
  return arrondi(bas - (Math.max(0, valeur) / max) * (bas - haut))
}

/**
 * Une courbe lisse qui passe par tous les points sans dépasser (spline monotone de
 * Fritsch-Carlson) : une hausse ne fait jamais croire à une baisse entre deux points.
 */
export function cheminLisse(points: readonly Point[]): string {
  if (points.length === 0) return ''
  const [premier] = points
  if (points.length === 1 || !premier) return `M${premier?.x ?? 0},${premier?.y ?? 0}`
  const n = points.length
  const dx: number[] = []
  const pentes: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const a = points[i]!
    const b = points[i + 1]!
    dx.push(b.x - a.x)
    pentes.push(b.x === a.x ? 0 : (b.y - a.y) / (b.x - a.x))
  }
  const tangentes = points.map((_, i) => {
    if (i === 0) return pentes[0]!
    if (i === n - 1) return pentes[n - 2]!
    const avant = pentes[i - 1]!
    const apres = pentes[i]!
    return avant * apres <= 0 ? 0 : (2 * avant * apres) / (avant + apres)
  })
  let chemin = `M${arrondi(premier.x)},${arrondi(premier.y)}`
  for (let i = 0; i < n - 1; i++) {
    const a = points[i]!
    const b = points[i + 1]!
    const tiers = dx[i]! / 3
    chemin += ` C${arrondi(a.x + tiers)},${arrondi(a.y + tangentes[i]! * tiers)} ${arrondi(b.x - tiers)},${arrondi(
      b.y - tangentes[i + 1]! * tiers,
    )} ${arrondi(b.x)},${arrondi(b.y)}`
  }
  return chemin
}

/** L'aire sous une courbe lisse, fermée sur la ligne de base `bas`. */
export function aireLisse(points: readonly Point[], bas: number): string {
  if (points.length === 0) return ''
  const premier = points[0]!
  const dernier = points[points.length - 1]!
  return `${cheminLisse(points)} L${arrondi(dernier.x)},${bas} L${arrondi(premier.x)},${bas} Z`
}

/** L'indice de la colonne sous l'abscisse `x` (colonnes de même largeur), borné. */
export function colonneSous(x: number, gauche: number, largeur: number, nombre: number): number {
  if (nombre <= 0) return 0
  return Math.min(nombre - 1, Math.max(0, Math.floor((x - gauche) / (largeur / nombre))))
}
