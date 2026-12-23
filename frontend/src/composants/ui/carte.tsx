import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** Le conteneur de base (v5) : fond blanc, coins de 22 px, filet fin et ombre douce. */
export function Carte({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-2xl bg-card p-5 shadow-carte sm:p-6', className)} {...props} />
}

/** Une liste de lignes dans une seule carte, séparées par un filet (voir aussi `ListeGroupee`). */
export function ListeCarte({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn('divide-y divide-border/80 overflow-hidden rounded-2xl bg-card shadow-carte', className)}
      {...props}
    />
  )
}

/** Une rubrique d'écran : titre, action à droite, contenu. */
export function Rubrique({
  titre,
  action,
  children,
  className,
}: {
  titre: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex min-h-8 items-center justify-between gap-3 px-1">
        <h2 className="text-[19px] font-bold tracking-tight">{titre}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
