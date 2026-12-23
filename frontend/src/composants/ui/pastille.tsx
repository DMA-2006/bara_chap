/**
 * Pastille — un état en pastille douce (v5) : fond teinté à 12 %, texte foncé de la même
 * famille, point ou icône. Lisible (≥ 4,5:1) et pas criard.
 *
 * Props :
 * - `ton?: 'neutre' | 'succes' | 'info' | 'attention' | 'erreur' | 'marque'` (`'neutre'` par défaut) ;
 * - `icone?: Icon` (Phosphor, `bold`) ; sinon `point` (par défaut `true`) affiche un petit rond ;
 * - `taille?: 'sm' | 'md'` : 24 px (par défaut) ou 28 px de haut ;
 * - `children` : le libellé, court (« Disponible », « En attente ») ; `className`.
 */
import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type TonPastille = 'neutre' | 'succes' | 'info' | 'attention' | 'erreur' | 'marque'

const TONS: Readonly<Record<TonPastille, { fond: string; point: string }>> = {
  neutre: { fond: 'bg-muted text-muted-foreground', point: 'bg-muted-foreground/60' },
  succes: { fond: 'bg-succes/12 text-succes-fonce', point: 'bg-succes' },
  info: { fond: 'bg-info/12 text-info-fonce', point: 'bg-info' },
  attention: { fond: 'bg-attention/18 text-attention-fonce', point: 'bg-attention' },
  erreur: { fond: 'bg-destructive/10 text-erreur-fonce', point: 'bg-destructive' },
  marque: { fond: 'bg-primary-doux text-primary-fonce', point: 'bg-primary' },
}

export function Pastille({
  ton = 'neutre',
  icone: Icone,
  point = true,
  taille = 'sm',
  children,
  className,
}: {
  ton?: TonPastille
  icone?: Icon
  point?: boolean
  taille?: 'sm' | 'md'
  children: ReactNode
  className?: string
}) {
  const { fond, point: couleurPoint } = TONS[ton]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold whitespace-nowrap',
        taille === 'md' ? 'h-7 px-3 text-[13px]' : 'h-6 px-2.5 text-xs',
        fond,
        className,
      )}
    >
      {Icone ? (
        <Icone className="size-3.5" weight="bold" aria-hidden />
      ) : (
        point && <span aria-hidden className={cn('size-1.5 rounded-full', couleurPoint)} />
      )}
      {children}
    </span>
  )
}
