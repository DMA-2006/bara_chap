/**
 * CarteGraphique — la carte blanche d'un widget de tableau de bord qui porte un graphique :
 * un titre court, une action discrète à droite, le graphique dessous.
 *
 * Props :
 * - `titre: string` ; `sousTitre?: ReactNode` (une ligne discrète) ;
 * - `lien?: LinkProps` : toute la carte devient un lien (chevron en haut à droite) — à éviter
 *   si le graphique contient lui-même des liens (légende cliquable) ;
 * - `action?: { libelle: string; lien: LinkProps }` : un lien « Tout voir » en haut à droite ;
 * - `retard?: number` : décalage de l'apparition, en ms (cascade) ;
 * - `children`, `className`.
 */
import { CaretRight } from '@phosphor-icons/react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function CarteGraphique({
  titre,
  sousTitre,
  lien,
  action,
  retard = 0,
  children,
  className,
}: {
  titre: string
  sousTitre?: ReactNode
  lien?: LinkProps
  action?: { libelle: string; lien: LinkProps }
  retard?: number
  children: ReactNode
  className?: string
}) {
  const classes = cn(
    'group relative block animate-apparition rounded-[22px] bg-card p-4 shadow-carte sm:p-5',
    lien &&
      'transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    className,
  )
  const contenu = (
    <>
      <div className="mb-3 flex min-h-8 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[17px] leading-tight font-bold tracking-tight">{titre}</h2>
          {sousTitre && <p className="mt-0.5 text-[13px] text-muted-foreground">{sousTitre}</p>}
        </div>
        {lien && (
          <CaretRight
            className="mt-1 size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5"
            weight="bold"
            aria-hidden
          />
        )}
        {action && !lien && (
          <Link
            {...action.lien}
            className="-mt-1 -mr-2 inline-flex h-9 shrink-0 items-center gap-0.5 rounded-full px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-doux focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {action.libelle} <CaretRight className="size-3.5" weight="bold" aria-hidden />
          </Link>
        )}
      </div>
      {children}
    </>
  )
  const style = { animationDelay: `${retard}ms` }
  if (lien) {
    return (
      <Link {...lien} className={classes} style={style}>
        {contenu}
      </Link>
    )
  }
  return (
    <section className={classes} style={style}>
      {contenu}
    </section>
  )
}
