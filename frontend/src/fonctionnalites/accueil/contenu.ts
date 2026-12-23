/** Les textes et couleurs de la page d'accueil, séparés de la mise en page. Très peu de mots. */
import { CheckCircle, Crosshair, type Icon, Megaphone, Password, ShieldCheck, Wallet } from '@phosphor-icons/react'

import { type Metier, METIERS } from '@/api/demandes'
import type { Commune } from '@/api/types'
import { COMMUNES_ABIDJAN } from '@/lib/validation'

export const TOUS_LES_METIERS = Object.keys(METIERS) as Metier[]

/**
 * La couleur vive de chaque service, façon Réglages iOS (pictogramme blanc sur carré coloré).
 * Palette du guide v5 ; quelques teintes sont un peu assombries pour que le blanc reste lisible.
 */
export const COULEUR_SERVICE: Readonly<Record<Metier, string>> = {
  plomberie: '#0A84FF',
  electricite: '#F5A300',
  climatisation: '#32ADE6',
  menuiserie: '#A2845E',
  maconnerie: '#FF7A00',
  peinture: '#FF2D55',
  carrelage: '#00B5AD',
  soudure: '#FF453A',
  serrurerie: '#5E5CE6',
  vitrerie: '#30B0C7',
  electromenager: '#AF52DE',
  informatique: '#3A6FF8',
  videosurveillance: '#636366',
  groupe_electrogene: '#34C759',
  nettoyage: '#8E8CF5',
  jardinage: '#28B84C',
  demenagement: '#C69C6D',
  autre: '#8E8E93',
}

type Bloc = { icone: Icon; couleur: string; titre: string; texte: string }

/** Le parcours en trois temps : un pictogramme et quelques mots. */
export const ETAPES: readonly Bloc[] = [
  { icone: Megaphone, couleur: '#FF5A3C', titre: 'Exposez votre besoin', texte: 'Quelques mots, une photo.' },
  { icone: Crosshair, couleur: '#0A84FF', titre: 'Le radar trouve un pro', texte: 'Vérifié, près de chez vous.' },
  { icone: CheckCircle, couleur: '#34C759', titre: 'C’est réparé', texte: 'Vous validez, c’est fini.' },
]

/** La confiance en trois pastilles. */
export const CONFIANCE: readonly Bloc[] = [
  { icone: ShieldCheck, couleur: '#34C759', titre: 'Pros vérifiés', texte: 'Validés par l’équipe' },
  { icone: Password, couleur: '#5E5CE6', titre: 'Code secret', texte: 'Votre compte protégé' },
  { icone: Wallet, couleur: '#FF8A1F', titre: 'Mobile Money', texte: 'Pas d’espèces' },
]

/** Les pros qui « apparaissent » sur l'aperçu du radar : service et position en % du cadran. */
export const POINTS_RADAR: readonly { metier: Metier; x: number; y: number }[] = [
  { metier: 'plomberie', x: 24, y: 30 },
  { metier: 'electricite', x: 77, y: 22 },
  { metier: 'climatisation', x: 85, y: 62 },
  { metier: 'peinture', x: 16, y: 68 },
  { metier: 'informatique', x: 60, y: 86 },
]

/** Les communes d'Abidjan, puis les grandes villes de l'intérieur : 14 chacune (2 rangées de 7). */
export const LIEUX: Readonly<Record<'abidjan' | 'interieur', readonly Commune[]>> = {
  abidjan: [...COMMUNES_ABIDJAN, 'grand_bassam'],
  interieur: [
    'yamoussoukro',
    'bouake',
    'san_pedro',
    'daloa',
    'korhogo',
    'man',
    'gagnoa',
    'abengourou',
    'divo',
    'seguela',
    'odienne',
    'bondoukou',
    'soubre',
    'assinie',
  ],
}

/** Les couleurs des pastilles de lieu, en rotation (assez sombres pour une icône blanche). */
export const COULEURS_LIEUX = ['#E21B23', '#0A84FF', '#E8590C', '#2CA94B', '#5E5CE6', '#00A69E', '#AF52DE'] as const
