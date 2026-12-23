import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * Sur ordinateur, élargit un écran au-delà de la colonne de lecture de la coque (max-w-3xl) :
 * jusqu'à 72rem, centré dans l'espace laissé par la barre latérale. Au téléphone : rien.
 */
export function PleineLargeur({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'lg:relative lg:left-1/2 lg:w-[max(100%,min(calc(100vw-24rem),72rem))] lg:-translate-x-1/2',
        className,
      )}
    >
      {children}
    </div>
  )
}
