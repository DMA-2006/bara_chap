/**
 * La chronologie du radar, sans React : quand chaque pro « s'allume » et quand le spectacle
 * s'arrête. Le temps part du moment où l'on connaît sa position (les ondes partent déjà).
 *
 * - Réponse rapide : premier écho vers 0,65 s, les pros s'allument un par un jusqu'à ~1,65 s,
 *   fin à 2 s pile. Jamais plus de ~3 s, même avec beaucoup de pros.
 * - Réponse lente : on émet jusqu'à la réponse, puis les pros s'allument vite, et c'est fini.
 * - Mouvement réduit : pas de spectacle, les pros sont là dès la réponse.
 */
export const DUREES_RADAR = {
  /** Le premier pro ne s'allume pas avant ce moment : on voit d'abord le radar émettre. */
  premierEcho: 650,
  /** Si la réponse est là, tous les pros sont allumés à ce moment. */
  finRevelations: 1650,
  /** Fenêtre minimale pour allumer les pros quand la réponse est tardive. */
  fenetreMin: 450,
  ecartMax: 320,
  /** Le temps de voir le dernier pro allumé. */
  pause: 450,
  /** Le spectacle dure au moins ça. */
  spectacleMin: 2000,
  /** Mouvement réduit : petite pause après la réponse, sans animation. */
  sobre: 350,
} as const

export type Chronologie = {
  /** Moment (ms) où chaque pro s'allume, du plus proche au plus loin. */
  revelations: readonly number[]
  /** Moment (ms) où l'on passe aux résultats. */
  fin: number
}

/** `n` pros, réponse reçue `reponseMs` après le départ. */
export function chronologie(n: number, reponseMs: number, sobre = false): Chronologie {
  const reponse = Math.max(0, reponseMs)
  if (sobre) return { revelations: Array.from({ length: n }, () => reponse), fin: reponse + DUREES_RADAR.sobre }
  const debut = Math.max(reponse, DUREES_RADAR.premierEcho)
  const fenetre = Math.max(DUREES_RADAR.finRevelations - debut, DUREES_RADAR.fenetreMin)
  // Beaucoup de pros : ils s'allument en rafale, la fenêtre ne s'allonge pas.
  const ecart = n > 1 ? Math.min(DUREES_RADAR.ecartMax, fenetre / (n - 1)) : 0
  const revelations = Array.from({ length: n }, (_, i) => Math.round(debut + i * ecart))
  const dernier = revelations.at(-1) ?? debut
  return { revelations, fin: Math.max(DUREES_RADAR.spectacleMin, dernier + DUREES_RADAR.pause) }
}

/** Combien de pros sont allumés à `ecouleMs`. */
export const allumesA = ({ revelations }: Chronologie, ecouleMs: number): number =>
  revelations.filter((t) => t <= ecouleMs).length
