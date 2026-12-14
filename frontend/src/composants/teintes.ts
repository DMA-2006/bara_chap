/**
 * Les teintes vives façon iOS pour les tuiles d'icône (`TuileIcone`, barre latérale, listes
 * groupées, widgets). Chacune laisse une icône blanche à 3:1 au moins (WCAG 1.4.11).
 *
 * `teinte` : la couleur de la tuile (hexadécimal, pour un `style`) ;
 * `texte` : une variante lisible sur blanc (≥ 4,5:1), pour une icône ou un chiffre sur fond clair ;
 * `doux` : la classe d'un fond très léger de la même famille.
 * `marque` est le dégradé signature (rouge → mandarine), à réserver à l'élément phare.
 */
export type Teinte =
  | 'marque'
  | 'rouge'
  | 'orange'
  | 'jaune'
  | 'vert'
  | 'menthe'
  | 'cyan'
  | 'bleu'
  | 'indigo'
  | 'violet'
  | 'rose'
  | 'brun'
  | 'gris'

export const TEINTES: Readonly<Record<Teinte, { teinte: string; texte: string; doux: string }>> = {
  marque: { teinte: '#E21B23', texte: '#B3121A', doux: 'bg-[#E21B23]/10' },
  rouge: { teinte: '#FF3B30', texte: '#D70015', doux: 'bg-[#FF3B30]/12' },
  orange: { teinte: '#E8590C', texte: '#BD4A08', doux: 'bg-[#FF7A00]/12' },
  jaune: { teinte: '#BF8A00', texte: '#8A5300', doux: 'bg-[#FFB800]/16' },
  vert: { teinte: '#2CA94B', texte: '#146C3B', doux: 'bg-[#34C759]/14' },
  menthe: { teinte: '#00A69E', texte: '#00756F', doux: 'bg-[#00C7BE]/14' },
  cyan: { teinte: '#1B9DDA', texte: '#126E9A', doux: 'bg-[#32ADE6]/14' },
  bleu: { teinte: '#0A84FF', texte: '#0B5CB3', doux: 'bg-[#0A84FF]/12' },
  indigo: { teinte: '#5E5CE6', texte: '#4B49C8', doux: 'bg-[#5E5CE6]/12' },
  violet: { teinte: '#AF52DE', texte: '#8A3AB5', doux: 'bg-[#AF52DE]/12' },
  rose: { teinte: '#FF2D55', texte: '#C8002A', doux: 'bg-[#FF2D55]/12' },
  brun: { teinte: '#A2845E', texte: '#7A6246', doux: 'bg-[#A2845E]/14' },
  gris: { teinte: '#8E8E93', texte: '#5E5E63', doux: 'bg-[#8E8E93]/14' },
}

/** Le style en ligne du fond d'une tuile : aplat, ou dégradé signature pour `marque`. */
export function fondTeinte(teinte: Teinte): { background: string } {
  if (teinte === 'marque') {
    return { background: 'linear-gradient(135deg, var(--marque-1), var(--marque-2) 55%, var(--marque-3))' }
  }
  return { background: TEINTES[teinte].teinte }
}

/**
 * Les tailles de tuile : côté et rayon (proportionnel, comme les icônes iOS). L'icône occupe
 * toujours 56 % de la tuile, même si l'appelant change la taille par `className`.
 */
export const TAILLES_TUILE = {
  xs: 'size-7 rounded-[8px]',
  sm: 'size-8 rounded-[9px]',
  md: 'size-12 rounded-[14px]',
  lg: 'size-16 rounded-[19px]',
} as const

export type TailleTuile = keyof typeof TAILLES_TUILE
