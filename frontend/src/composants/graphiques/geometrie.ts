/**
 * Géométrie des graphiques circulaires (anneaux, jauges, donut, radar, rosace) : calculs purs,
 * testés à part (geometrie.test.ts).
 *
 * Les angles sont en degrés, 0° en haut (midi), dans le sens des aiguilles d'une montre :
 * le sens dans lequel on lit un cadran.
 */

export type Point = { x: number; y: number }

/** Deux décimales suffisent à l'écran et gardent les chemins SVG courts. */
const arrondi = (n: number) => Math.round(n * 100) / 100

/** `n` ramené entre `min` et `max` ; un nombre invalide (NaN) vaut `min`. */
export function borner(n: number, min = 0, max = 1): number {
  if (Number.isNaN(n)) return min
  return Math.min(max, Math.max(min, n))
}

/** La part `valeur / max`, entre 0 et 1 ; 0 quand `max` est nul ou négatif. */
export function fraction(valeur: number, max: number): number {
  if (!(max > 0)) return 0
  return borner(valeur / max)
}

/** Le point à `rayon` du centre, sur l'angle donné (0° en haut, sens horaire). */
export function polaire(cx: number, cy: number, rayon: number, angle: number): Point {
  const radians = ((angle - 90) * Math.PI) / 180
  return { x: arrondi(cx + rayon * Math.cos(radians)), y: arrondi(cy + rayon * Math.sin(radians)) }
}

/**
 * Un arc de cercle, de `debut` à `fin` dans le sens horaire. Un tour complet (ou plus) est
 * tracé en deux demi-cercles : un seul arc SVG de 360° ne se dessine pas.
 */
export function cheminArc(cx: number, cy: number, rayon: number, debut: number, fin: number): string {
  const etendue = fin - debut
  if (etendue <= 0) return ''
  if (etendue >= 360) {
    const a = polaire(cx, cy, rayon, debut)
    const b = polaire(cx, cy, rayon, debut + 180)
    return `M${a.x},${a.y} A${rayon},${rayon} 0 1 1 ${b.x},${b.y} A${rayon},${rayon} 0 1 1 ${a.x},${a.y}`
  }
  const a = polaire(cx, cy, rayon, debut)
  const b = polaire(cx, cy, rayon, fin)
  const grand = etendue > 180 ? 1 : 0
  return `M${a.x},${a.y} A${rayon},${rayon} 0 ${grand} 1 ${b.x},${b.y}`
}

/**
 * Un secteur de couronne (part de rosace) entre deux rayons et deux angles. Rayon intérieur
 * nul : une part de tarte pointue.
 */
export function cheminSecteur(
  cx: number,
  cy: number,
  interieur: number,
  exterieur: number,
  debut: number,
  fin: number,
): string {
  if (fin <= debut || exterieur <= interieur) return ''
  const grand = fin - debut > 180 ? 1 : 0
  const a = polaire(cx, cy, exterieur, debut)
  const b = polaire(cx, cy, exterieur, fin)
  if (interieur <= 0) {
    return `M${arrondi(cx)},${arrondi(cy)} L${a.x},${a.y} A${exterieur},${exterieur} 0 ${grand} 1 ${b.x},${b.y} Z`
  }
  const c = polaire(cx, cy, interieur, fin)
  const d = polaire(cx, cy, interieur, debut)
  return (
    `M${a.x},${a.y} A${exterieur},${exterieur} 0 ${grand} 1 ${b.x},${b.y} ` +
    `L${c.x},${c.y} A${interieur},${interieur} 0 ${grand} 0 ${d.x},${d.y} Z`
  )
}

/**
 * Les parts d'un donut, en centièmes du tour (pour un cercle à `pathLength="100"`) : où chacune
 * commence et sa longueur. `ecart` (en centièmes) sépare les parts, sauf s'il n'y en a qu'une.
 * Une part nulle garde sa place dans la liste avec une longueur 0.
 */
export function segmentsDonut(valeurs: readonly number[], ecart = 0): { debut: number; longueur: number }[] {
  const positives = valeurs.map((v) => Math.max(0, v))
  const total = positives.reduce((a, b) => a + b, 0)
  if (total <= 0) return valeurs.map(() => ({ debut: 0, longueur: 0 }))
  const visibles = positives.filter((v) => v > 0).length
  const espace = visibles > 1 ? ecart : 0
  let curseur = 0
  return positives.map((v) => {
    const part = (v / total) * 100
    const segment = { debut: arrondi(curseur + espace / 2), longueur: v > 0 ? arrondi(Math.max(0, part - espace)) : 0 }
    curseur += part
    return segment
  })
}

/**
 * Des pourcentages entiers dont la somme fait exactement 100 (méthode du plus fort reste) :
 * « 33 %, 33 %, 34 % » plutôt que trois « 33 % » qui n'en font que 99.
 */
export function pourcentages(valeurs: readonly number[]): number[] {
  const positives = valeurs.map((v) => Math.max(0, v))
  const total = positives.reduce((a, b) => a + b, 0)
  if (total <= 0) return valeurs.map(() => 0)
  const bruts = positives.map((v) => (v / total) * 100)
  const entiers = bruts.map(Math.floor)
  let reste = 100 - entiers.reduce((a, b) => a + b, 0)
  const ordre = bruts.map((b, i) => ({ i, r: b - Math.floor(b) })).sort((a, b) => b.r - a.r || a.i - b.i)
  for (const { i } of ordre) {
    if (reste <= 0) break
    entiers[i] = (entiers[i] ?? 0) + 1
    reste -= 1
  }
  return entiers
}

/** Les sommets d'un radar : l'axe `i` sur l'angle `360 × i / n`, à `valeur × rayon` du centre. */
export function pointsRadar(valeurs: readonly number[], cx: number, cy: number, rayon: number): Point[] {
  const n = valeurs.length
  return valeurs.map((v, i) => polaire(cx, cy, borner(v) * rayon, (360 * i) / Math.max(1, n)))
}

/** « x,y x,y … » pour l'attribut `points` d'un `<polygon>`. */
export function polygone(points: readonly Point[]): string {
  return points.map((p) => `${p.x},${p.y}`).join(' ')
}

/**
 * Le rayon d'une part de rosace dont l'AIRE est proportionnelle à la valeur (l'œil lit des
 * surfaces : un rayon proportionnel exagérerait les grands nombres). Valeur nulle : `interieur`.
 */
export function rayonRosace(valeur: number, max: number, interieur: number, exterieur: number): number {
  const f = fraction(valeur, max)
  return arrondi(Math.sqrt(interieur ** 2 + f * (exterieur ** 2 - interieur ** 2)))
}

/** Le décalage de trait qui montre la part `f` d'un tracé à `pathLength="100"`. */
export const decalage = (f: number) => arrondi(100 * (1 - borner(f)))
