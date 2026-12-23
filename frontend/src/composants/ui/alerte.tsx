import { CheckCircle, Info, WarningCircle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type Ton = 'erreur' | 'info' | 'succes'

/** v5 : fond doux teinté de la couleur de l'état, icône pleine colorée, texte foncé lisible. */
const STYLES: Readonly<Record<Ton, { classes: string; icone: string; Icone: typeof Info }>> = {
  erreur: {
    classes: 'bg-destructive/[0.07] text-foreground ring-destructive/15',
    icone: 'text-destructive',
    Icone: WarningCircle,
  },
  info: { classes: 'bg-info/[0.08] text-foreground ring-info/15', icone: 'text-info', Icone: Info },
  succes: { classes: 'bg-succes/[0.09] text-foreground ring-succes/20', icone: 'text-succes', Icone: CheckCircle },
}

export function Alerte({ children, ton = 'erreur' }: { children: ReactNode; ton?: Ton }) {
  const { classes, icone, Icone } = STYLES[ton]
  return (
    <div
      role={ton === 'erreur' ? 'alert' : 'status'}
      className={cn(
        'flex animate-apparition items-start gap-3 rounded-2xl px-4 py-3.5 text-sm leading-relaxed ring-1 ring-inset',
        classes,
      )}
    >
      <Icone className={cn('mt-px size-5 shrink-0', icone)} weight="fill" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
