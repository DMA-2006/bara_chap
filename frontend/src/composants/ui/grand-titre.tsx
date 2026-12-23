/**
 * GrandTitre — l'en-tête d'écran façon iOS : un retour clair « ‹ Accueil » en haut à gauche,
 * une action à droite, puis un grand titre (32 px, gras) et une phrase courte. On sait toujours
 * où l'on est et comment revenir.
 *
 * Props :
 * - `titre: ReactNode` ;
 * - `sousTitre?: ReactNode` : une phrase, pas plus ;
 * - `retour?: LinkProps & { libelle: string }` : où revient « ‹ libellé » (ex.
 *   `{ to: '/client', libelle: 'Accueil' }`) ;
 * - `action?: ReactNode` : à droite de la ligne du retour (bouton icône, lien « Modifier »…) ;
 * - `actions?: ReactNode` : sous le titre à droite sur ordinateur (boutons) ;
 * - `etiquette?: ReactNode` : au-dessus du titre (pastille, référence) ;
 * - `className`.
 */
import { CaretLeft } from '@phosphor-icons/react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function GrandTitre({
  titre,
  sousTitre,
  retour,
  action,
  actions,
  etiquette,
  className,
}: {
  titre: ReactNode
  sousTitre?: ReactNode
  retour?: LinkProps & { libelle: string }
  action?: ReactNode
  actions?: ReactNode
  etiquette?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('space-y-2', className)}>
      {(retour || action) && (
        <div className="-mx-1 flex min-h-11 items-center justify-between gap-3">
          {retour ? (
            <Link
              {...retour}
              className="group inline-flex h-11 min-w-0 items-center gap-0.5 rounded-full pr-3 pl-0.5 text-[16px] font-semibold text-primary transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <CaretLeft
                className="size-[22px] shrink-0 transition-transform group-hover:-translate-x-0.5"
                weight="bold"
                aria-hidden
              />
              <span className="truncate">{retour.libelle}</span>
            </Link>
          ) : (
            <span />
          )}
          {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          {etiquette}
          <h1 className="text-[30px] leading-[1.1] font-bold tracking-tight text-balance sm:text-[34px]">{titre}</h1>
          {sousTitre && <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{sousTitre}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  )
}
