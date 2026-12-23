/**
 * TuileMetier — le pictogramme d'un service façon Réglages iOS : icône Phosphor `fill` blanche
 * sur un carré arrondi de la couleur du service (`styleMetier`).
 *
 * Props :
 * - `metier: Metier` ;
 * - `taille?: 'xs' | 'sm' | 'md' | 'lg'` : 28, 32, 48 (par défaut) ou 64 px ;
 * - `choisie?: boolean` : service sélectionné — anneau rouge autour et petite coche ;
 * - `className` : une taille ou un rayon passés ici l'emportent (`size-10 rounded-full`…).
 *
 * La couleur est posée en `style` : un `bg-…` passé par `className` ne peut pas l'effacer.
 * Décorative (`aria-hidden`) : le nom du service est écrit à côté.
 */
import { Check } from '@phosphor-icons/react'

import type { Metier } from '@/api/demandes'
import { cn } from '@/lib/utils'

import { styleMetier } from './icones-metiers'
import { TAILLES_TUILE, type TailleTuile } from './teintes'

export function TuileMetier({
  metier,
  choisie = false,
  taille = 'md',
  className,
}: {
  metier: Metier
  choisie?: boolean
  taille?: TailleTuile
  className?: string
}) {
  const { icone: Pictogramme, teinte } = styleMetier(metier)
  return (
    <span
      aria-hidden
      style={{ backgroundColor: teinte }}
      className={cn(
        'relative flex shrink-0 items-center justify-center text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_1px_2px_rgb(60_30_20/0.12)] transition-[box-shadow,transform] duration-200',
        TAILLES_TUILE[taille],
        choisie && 'ring-2 ring-primary ring-offset-2 ring-offset-card',
        className,
      )}
    >
      <Pictogramme weight="fill" className="size-[56%]" />
      {choisie && (
        <span className="absolute -right-1.5 -bottom-1.5 flex size-5 animate-ressort items-center justify-center rounded-full bg-primary text-white ring-2 ring-card">
          <Check className="size-3" weight="bold" />
        </span>
      )}
    </span>
  )
}
