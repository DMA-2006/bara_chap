/**
 * Un pictogramme et une couleur par service, façon Réglages iOS (icône blanche sur carré coloré),
 * partagés par l'accueil, les espaces et `TuileMetier`.
 *
 * `styleMetier(metier)` et `ICONES_METIERS` exposent :
 * - `icone` : le pictogramme Phosphor (à dessiner en `weight="fill"` sur la tuile) ;
 * - `image` : le nom de l'illustration `Icone3D` (historique) ;
 * - `teinte` : la couleur de la tuile en hexadécimal (pour un `style`), assombrie juste ce qu'il
 *   faut pour que l'icône blanche passe 3:1 (contraste des éléments graphiques, WCAG 1.4.11) ;
 * - `fond` : la même en classe Tailwind (`bg-[#…]`) ;
 * - `couleur` : une classe de texte de la même famille, lisible sur blanc (≥ 4,5:1) — pour un
 *   libellé ou une icône seule sur fond clair ;
 * - `doux` : un fond très léger de la même teinte (`bg-[#…]/12`), pour une puce ou une carte choisie.
 *
 * Les classes sont écrites en entier (et non construites) pour que Tailwind les trouve.
 */
import {
  AppWindow,
  DotsThree,
  Drop,
  Flame,
  GasPump,
  GridNine,
  Hammer,
  type Icon,
  Key,
  Laptop,
  Lightning,
  PaintRoller,
  Plant,
  SecurityCamera,
  Snowflake,
  Sparkle,
  Truck,
  Wall,
  WashingMachine,
} from '@phosphor-icons/react'

import { type Metier, METIERS } from '@/api/demandes'

import type { NomIcone3D } from './icones3d'

export type StyleMetier = {
  icone: Icon
  image: NomIcone3D
  teinte: string
  fond: string
  couleur: string
  doux: string
}

const STYLES: Readonly<Record<Metier, StyleMetier>> = {
  plomberie: {
    icone: Drop,
    image: 'plunger',
    teinte: '#0A84FF',
    fond: 'bg-[#0A84FF]',
    couleur: 'text-[#0073E8]',
    doux: 'bg-[#0A84FF]/12',
  },
  electricite: {
    icone: Lightning,
    image: 'high-voltage',
    teinte: '#BF8A00',
    fond: 'bg-[#BF8A00]',
    couleur: 'text-[#996E00]',
    doux: 'bg-[#FFB800]/16',
  },
  climatisation: {
    icone: Snowflake,
    image: 'snowflake',
    teinte: '#1B9DDA',
    fond: 'bg-[#1B9DDA]',
    couleur: 'text-[#157EAF]',
    doux: 'bg-[#32ADE6]/14',
  },
  menuiserie: {
    icone: Hammer,
    image: 'carpentry-saw',
    teinte: '#A2845E',
    fond: 'bg-[#A2845E]',
    couleur: 'text-[#8C7251]',
    doux: 'bg-[#A2845E]/14',
  },
  maconnerie: {
    icone: Wall,
    image: 'brick',
    teinte: '#ED7100',
    fond: 'bg-[#ED7100]',
    couleur: 'text-[#BD5A00]',
    doux: 'bg-[#FF7A00]/12',
  },
  peinture: {
    icone: PaintRoller,
    image: 'paintbrush',
    teinte: '#FF2D55',
    fond: 'bg-[#FF2D55]',
    couleur: 'text-[#EC002D]',
    doux: 'bg-[#FF2D55]/12',
  },
  carrelage: {
    icone: GridNine,
    image: 'triangular-ruler',
    teinte: '#00A69E',
    fond: 'bg-[#00A69E]',
    couleur: 'text-[#00857F]',
    doux: 'bg-[#00C7BE]/14',
  },
  soudure: {
    icone: Flame,
    image: 'fire',
    teinte: '#FF453A',
    fond: 'bg-[#FF453A]',
    couleur: 'text-[#E0200F]',
    doux: 'bg-[#FF453A]/12',
  },
  serrurerie: {
    icone: Key,
    image: 'key',
    teinte: '#5E5CE6',
    fond: 'bg-[#5E5CE6]',
    couleur: 'text-[#5E5CE6]',
    doux: 'bg-[#5E5CE6]/12',
  },
  vitrerie: {
    icone: AppWindow,
    image: 'window',
    teinte: '#2CA1B7',
    fond: 'bg-[#2CA1B7]',
    couleur: 'text-[#238192]',
    doux: 'bg-[#30B0C7]/14',
  },
  electromenager: {
    icone: WashingMachine,
    image: 'electric-plug',
    teinte: '#AF52DE',
    fond: 'bg-[#AF52DE]',
    couleur: 'text-[#AA47DC]',
    doux: 'bg-[#AF52DE]/12',
  },
  informatique: {
    icone: Laptop,
    image: 'laptop',
    teinte: '#3A6FF8',
    fond: 'bg-[#3A6FF8]',
    couleur: 'text-[#356BF8]',
    doux: 'bg-[#3A6FF8]/12',
  },
  videosurveillance: {
    icone: SecurityCamera,
    image: 'video-camera',
    teinte: '#636366',
    fond: 'bg-[#636366]',
    couleur: 'text-[#636366]',
    doux: 'bg-[#636366]/12',
  },
  groupe_electrogene: {
    icone: GasPump,
    image: 'fuel-pump',
    teinte: '#2CA94B',
    fond: 'bg-[#2CA94B]',
    couleur: 'text-[#24883D]',
    doux: 'bg-[#34C759]/14',
  },
  nettoyage: {
    icone: Sparkle,
    image: 'broom',
    teinte: '#8987F5',
    fond: 'bg-[#8987F5]',
    couleur: 'text-[#6562F1]',
    doux: 'bg-[#8E8CF5]/16',
  },
  jardinage: {
    icone: Plant,
    image: 'seedling',
    teinte: '#4C9A2A',
    fond: 'bg-[#4C9A2A]',
    couleur: 'text-[#3F8A22]',
    doux: 'bg-[#4C9A2A]/12',
  },
  demenagement: {
    icone: Truck,
    image: 'delivery-truck',
    teinte: '#BC8B53',
    fond: 'bg-[#BC8B53]',
    couleur: 'text-[#996D3C]',
    doux: 'bg-[#C69C6D]/16',
  },
  autre: {
    icone: DotsThree,
    image: 'toolbox',
    teinte: '#8E8E93',
    fond: 'bg-[#8E8E93]',
    couleur: 'text-[#76767B]',
    doux: 'bg-[#8E8E93]/14',
  },
}

export const ICONES_METIERS: readonly ({ metier: Metier } & StyleMetier)[] = (Object.keys(METIERS) as Metier[]).map(
  (metier) => ({ metier, ...STYLES[metier] }),
)

export function styleMetier(metier: Metier): StyleMetier {
  return STYLES[metier]
}
