/**
 * TuileIcone — une icône blanche sur un carré arrondi coloré, comme dans les Réglages iOS.
 * Sert aux listes groupées (`LigneListe`), à la barre latérale, aux widgets.
 *
 * Props :
 * - `icone: Icon` (Phosphor, dessinée en `fill`) ;
 * - `teinte?: Teinte` (`'bleu'` par défaut ; voir `teintes.ts` : marque, rouge, orange, jaune,
 *   vert, menthe, cyan, bleu, indigo, violet, rose, brun, gris) ;
 * - `taille?: 'xs' | 'sm' | 'md' | 'lg'` : 28, 32 (par défaut), 48 ou 64 px ;
 * - `className`.
 *
 * Décorative (`aria-hidden`) : le libellé est écrit à côté.
 */
import type { Icon } from '@phosphor-icons/react'

import { cn } from '@/lib/utils'

import { fondTeinte, TAILLES_TUILE, type TailleTuile, type Teinte } from './teintes'

export function TuileIcone({
  icone: Icone,
  teinte = 'bleu',
  taille = 'sm',
  className,
}: {
  icone: Icon
  teinte?: Teinte
  taille?: TailleTuile
  className?: string
}) {
  return (
    <span
      aria-hidden
      style={fondTeinte(teinte)}
      className={cn(
        'flex shrink-0 items-center justify-center text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_1px_2px_rgb(60_30_20/0.12)]',
        TAILLES_TUILE[taille],
        className,
      )}
    >
      <Icone weight="fill" className="size-[58%]" />
    </span>
  )
}
