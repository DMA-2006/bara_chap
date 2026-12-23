/**
 * La chronologie du radar, sans React : quand chaque pro « s'allume » et quand la recherche
 * est finie. Le temps part du moment où l'on connaît sa position (les ondes partent déjà).
 *
 * Une fois la recherche finie, le radar reste affiché : c'est la personne qui passe à la liste
 * (« Voir les N pros »). On prend donc le temps de montrer chaque pro.
 *
 * - Réponse rapide : premier écho vers 1,4 s, les pros s'allument un par un jusqu'à ~4 s.
 * - Réponse lente : on émet jusqu'à la réponse, puis les pros s'allument un peu plus vite.
 * - Mouvement réduit : pas de spectacle, les pros sont là dès la réponse.
 */
export const DUREES_RADAR = {
  /** Le premier pro ne s'allume pas avant ce moment : on voit d'abord le radar émettre. */
  premierEcho: 1400,
  /** Si la réponse est là, tous les pros sont allumés à ce moment. */
  finRevelations: 4000,
  /** Fenêtre minimale pour allumer les pros quand la réponse est tardive. */
  fenetreMin: 1200,
  /** Au plus ce temps entre deux pros : chacun a le temps d'être vu. */
  ecartMax: 650,
  /** Le temps de voir le dernier pro allumé avant que la recherche se dise finie. */
  pause: 700,
  /** La recherche ne se dit pas finie avant ce moment, même sans aucun pro. */
  spectacleMin: 3000,
  /** Mouvement réduit : petite pause après la réponse, sans animation. */
  sobre: 350,
} as const

export type Chronologie = {
  /** Moment (ms) où chaque pro s'allume, du plus proche au plus loin. */
  revelations: readonly number[]
  /** Moment (ms) où la recherche est finie : le radar s'apaise et propose la liste. */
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
