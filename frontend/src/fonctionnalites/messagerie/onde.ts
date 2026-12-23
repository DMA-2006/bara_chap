/**
 * La messagerie sans React : l'onde d'une note vocale, les gestes du bouton micro, les
 * durées et tailles affichées.
 */

/** Nombre de barres dans l'onde d'une note vocale. */
export const BARRES_ONDE = 36

/**
 * Résume un signal audio en `n` barres de 0 à 1 (moyenne quadratique par tranche), mises à
 * l'échelle sur la plus haute : une voix basse remplit quand même la bulle. Jamais une barre
 * nulle, pour que le silence se voie.
 */
export function picsAudio(echantillons: ArrayLike<number>, n = BARRES_ONDE): number[] {
  if (echantillons.length === 0 || n <= 0) return Array.from({ length: Math.max(0, n) }, () => MINIMUM)
  const tranche = echantillons.length / n
  const brutes = Array.from({ length: n }, (_, i) => {
    const debut = Math.floor(i * tranche)
    const fin = Math.max(debut + 1, Math.floor((i + 1) * tranche))
    let somme = 0
    for (let j = debut; j < fin && j < echantillons.length; j++) somme += echantillons[j]! ** 2
    return Math.sqrt(somme / (fin - debut))
  })
  const plus = Math.max(...brutes)
  return brutes.map((v) => (plus > 0 ? Math.max(MINIMUM, v / plus) : MINIMUM))
}
const MINIMUM = 0.08

/** Une onde de repli, régulière et calme, tant que le son n'est pas décodé. */
export function ondeParDefaut(n = BARRES_ONDE): number[] {
  return Array.from({ length: n }, (_, i) => 0.3 + 0.18 * Math.sin(i * 0.9) + 0.12 * Math.sin(i * 2.3))
}

/** « 0:07 », « 1:42 ». */
export function formaterDuree(secondes: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(secondes) ? secondes : 0))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** « 820 Ko », « 2,4 Mo ». */
export function formaterTaille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`
  return `${(octets / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`
}

/** Glisser vers la gauche de cette distance (px) annule la note vocale. */
export const SEUIL_ANNULER = 110
/** Glisser vers le haut de cette distance (px) verrouille l'enregistrement : on peut lâcher. */
export const SEUIL_VERROUILLER = 80
/** Plus court que ça (ms), c'est un toucher, pas un enregistrement : on explique le geste. */
export const DUREE_MIN_MS = 700

export type Geste = 'annuler' | 'verrouiller' | null

/** Ce que veut dire le doigt, déplacé de (dx, dy) depuis l'appui sur le micro. */
export function lireGeste(dx: number, dy: number): Geste {
  // Le geste le plus franc l'emporte : un glissé en diagonale ne fait pas les deux.
  const versGauche = -dx / SEUIL_ANNULER
  const versHaut = -dy / SEUIL_VERROUILLER
  if (versGauche >= 1 && versGauche >= versHaut) return 'annuler'
  if (versHaut >= 1) return 'verrouiller'
  return null
}

/** Rang du fichier choisi : photo, PDF, ou rien d'acceptable. */
export function genreDuFichier(fichier: { type: string; name: string }): 'photo' | 'document' | null {
  if (fichier.type.startsWith('image/')) return 'photo'
  if (fichier.type === 'application/pdf' || fichier.name.toLowerCase().endsWith('.pdf')) return 'document'
  return null
}
