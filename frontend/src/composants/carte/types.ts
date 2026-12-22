/**
 * Types et réglages partagés des cartes intégrées (`CarteIntegree`, `ChoixPosition`, `Itineraire`).
 *
 * Un marqueur (`MarqueurCarte`) :
 * - `genre: 'vous'` : point bleu pulsé « Vous » ; `rayon_m` facultatif = précision du GPS (halo) ;
 * - `genre: 'epingle'` : épingle rouge BARA'CHAP (lieu, destination) ; `deplacable` pour la poser ;
 * - `genre: 'pastille'` : rond coloré (couleur du service, `metier` pour son icône, sinon
 *   `initiales`) — un prestataire ; `actif` le grossit et affiche son `libelle` ;
 * - `genre: 'zone'` : un cercle de `rayon_m` mètres sans point précis (position approximative).
 * `libelle` sert de nom accessible (et de bulle pour une pastille active).
 */
import type { Metier } from '@/api/demandes'
import type { PointGeo } from '@/lib/geo/distance'

export type GenreMarqueur = 'vous' | 'epingle' | 'pastille' | 'zone'

export type MarqueurCarte = {
  id: string
  genre: GenreMarqueur
  point: PointGeo
  libelle: string
  /** Couleur d'une pastille ou d'une zone (hexadécimal) ; par défaut le rouge du logo. */
  couleur?: string
  metier?: Metier
  initiales?: string
  /** Rayon d'une zone, ou précision du point « vous », en mètres. */
  rayon_m?: number | null
  actif?: boolean
  deplacable?: boolean
}

/** Les props de la carte (voir `CarteIntegree.tsx`). */
export type ProprietesCarte = {
  marqueurs: readonly MarqueurCarte[]
  /** Centre initial ; sans lui, la carte s'ajuste aux marqueurs (ou Abidjan). */
  centre?: PointGeo | null
  zoom?: number
  /** Cadre la carte sur tous les marqueurs (à chaque changement de la liste). */
  ajuster?: boolean
  /** Hauteur CSS (ex. 280, '60dvh') ; 240 px par défaut. Ignorée si `className` fixe la hauteur. */
  hauteur?: number | string
  /** false : carte figée (aperçu), aucun geste ; true par défaut. */
  interactions?: boolean
  /** Le chemin à tracer (trait plein, bordure blanche) : deux points ou plus, dans l'ordre. */
  ligne?: readonly PointGeo[] | null
  /** Un texte posé au milieu du trait, sur la carte (« 2,4 km »). */
  etiquetteLigne?: string | null
  surClicMarqueur?: (id: string) => void
  surClicCarte?: (point: PointGeo) => void
  surDeplacement?: (id: string, point: PointGeo) => void
  /** Nom accessible de la carte (« Carte des prestataires »). */
  libelle?: string
  className?: string
}

/** Fond de carte : OpenStreetMap par défaut, ou `VITE_TUILES_URL` (même gabarit {z}/{x}/{y}). */
export const URL_TUILES = import.meta.env.VITE_TUILES_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

export const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'

/** Abidjan (Plateau) : centre par défaut quand rien n'est connu. */
export const CENTRE_PAR_DEFAUT: PointGeo = { latitude: 5.325, longitude: -4.02 }

/** Tailles et points d'ancrage des icônes de marqueur (en px). */
export const GABARITS = {
  vous: { taille: [24, 24], ancre: [12, 12] },
  epingle: { taille: [40, 50], ancre: [20, 48] },
  pastille: { taille: [52, 52], ancre: [26, 26] },
} as const
