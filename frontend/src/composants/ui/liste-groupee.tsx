/**
 * ListeGroupee et LigneListe — les listes groupées des Réglages iOS : une carte blanche, des
 * lignes avec une tuile d'icône colorée à gauche, un chevron à droite, des séparateurs fins
 * décalés (ils commencent après l'icône).
 *
 * ListeGroupee, props :
 * - `titre?: ReactNode` : petit titre au-dessus de la carte ;
 * - `action?: ReactNode` : à droite du titre (lien « Tout voir ») ;
 * - `pied?: ReactNode` : une note discrète sous la carte ;
 * - `children` : des `LigneListe` ; `className`.
 *
 * LigneListe, props :
 * - `titre: ReactNode` ; `sousTitre?: ReactNode` (une ligne, tronquée) ;
 * - à gauche, au choix : `icone?: Icon` + `teinte?: Teinte` (tuile colorée, `'bleu'` par défaut),
 *   ou `visuel?: ReactNode` (un `Avatar`, une `TuileMetier`…) ;
 * - `valeur?: ReactNode` : à droite, en gris (« 3 », « Activé », une `Pastille`) ;
 * - l'action, au choix : `lien?: LinkProps` (route interne), `href?: string` (tel:, https://wa.me…),
 *   ou `onClick?: () => void` (bouton) ; sans action, la ligne est un simple affichage ;
 * - `chevron?: boolean` : par défaut affiché pour `lien` et `onClick` ;
 * - `destructif?: boolean` : titre en rouge (« Se déconnecter ») ;
 * - `className`.
 */
import { CaretRight, type Icon } from '@phosphor-icons/react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { TuileIcone } from '@/composants/TuileIcone'
import type { Teinte } from '@/composants/teintes'
import { cn } from '@/lib/utils'

export function ListeGroupee({
  titre,
  action,
  pied,
  children,
  className,
}: {
  titre?: ReactNode
  action?: ReactNode
  pied?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('space-y-2', className)}>
      {(titre || action) && (
        <div className="flex min-h-7 items-end justify-between gap-3 px-4">
          {titre && (
            <h2 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">{titre}</h2>
          )}
          {action}
        </div>
      )}
      <ul className="overflow-hidden rounded-2xl bg-card shadow-carte [&>li+li_.separateur]:border-t">{children}</ul>
      {pied && <p className="px-4 text-[13px] leading-relaxed text-muted-foreground">{pied}</p>}
    </section>
  )
}

type Action =
  | { lien: LinkProps; href?: never; onClick?: never }
  | { href: string; lien?: never; onClick?: never }
  | { onClick: () => void; lien?: never; href?: never }
  | { lien?: never; href?: never; onClick?: never }

export function LigneListe({
  titre,
  sousTitre,
  icone,
  teinte = 'bleu',
  visuel,
  valeur,
  chevron,
  destructif = false,
  className,
  ...action
}: {
  titre: ReactNode
  sousTitre?: ReactNode
  icone?: Icon
  teinte?: Teinte
  visuel?: ReactNode
  valeur?: ReactNode
  chevron?: boolean
  destructif?: boolean
  className?: string
} & Action) {
  const interactive = Boolean(action.lien || action.href || action.onClick)
  const avecChevron = chevron ?? Boolean(action.lien || action.onClick)
  const gauche = visuel ?? (icone ? <TuileIcone icone={icone} teinte={teinte} /> : null)

  const contenu = (
    <>
      {gauche && <span className="flex shrink-0 py-2.5">{gauche}</span>}
      <span className="separateur flex min-h-14 min-w-0 flex-1 items-center gap-3 border-border/80 py-2.5 pr-4">
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block text-[15px] leading-snug font-medium',
              destructif ? 'text-destructive' : 'text-foreground',
            )}
          >
            {titre}
          </span>
          {sousTitre && <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{sousTitre}</span>}
        </span>
        {valeur !== undefined && valeur !== null && (
          <span className="shrink-0 text-[15px] text-muted-foreground tabular-nums">{valeur}</span>
        )}
        {avecChevron && <CaretRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" aria-hidden />}
      </span>
    </>
  )

  const classes = cn(
    'flex w-full items-center gap-3.5 pl-4 text-left',
    interactive &&
      'transition-colors duration-150 hover:bg-muted/50 active:bg-muted focus-visible:bg-muted focus-visible:outline-none',
    className,
  )

  return (
    <li>
      {action.lien ? (
        <Link {...action.lien} className={classes}>
          {contenu}
        </Link>
      ) : action.href ? (
        <a href={action.href} className={classes}>
          {contenu}
        </a>
      ) : action.onClick ? (
        <button type="button" onClick={action.onClick} className={classes}>
          {contenu}
        </button>
      ) : (
        <div className={classes}>{contenu}</div>
      )}
    </li>
  )
}
