/**
 * Widget et GrilleWidgets — les tuiles d'un tableau de bord façon widgets iOS : une icône
 * colorée, un libellé court, un gros chiffre, un mini graphique facultatif.
 *
 * Widget, props :
 * - `libelle: string` : ce que compte le chiffre (« Demandes en cours ») ;
 * - `valeur?: ReactNode` : le chiffre, déjà formaté ;
 * - `sousTitre?: ReactNode` : une ligne discrète sous le chiffre ;
 * - `icone?: Icon` et `teinte?: Teinte` (`'bleu'` par défaut) : la tuile d'icône en haut à gauche ;
 * - `largeur?: 1 | 2` : 1×1 (par défaut) ou 2×1 (occupe deux colonnes de `GrilleWidgets`) ;
 * - `variante?: 'clair' | 'marque'` : carte blanche, ou dégradé signature (un seul par écran) ;
 * - `enTete?: ReactNode` : en haut à droite (une `Pastille`) ;
 * - `lien?: LinkProps` : tout le widget devient un lien (avec un chevron discret) ;
 * - `children` : le mini graphique (`<GraphiqueBarres variante="sombre" />` sur `marque`) ;
 * - `className`.
 *
 * GrilleWidgets, props : `children`, `colonnes?: 2 | 4` (au téléphone 2 colonnes ; sur
 * ordinateur `colonnes`, 4 par défaut), `className`.
 */
import { CaretRight, type Icon } from '@phosphor-icons/react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import type { Teinte } from './teintes'
import { TuileIcone } from './TuileIcone'

export function Widget({
  libelle,
  valeur,
  sousTitre,
  icone,
  teinte = 'bleu',
  largeur = 1,
  variante = 'clair',
  enTete,
  lien,
  children,
  className,
}: {
  libelle: string
  valeur?: ReactNode
  sousTitre?: ReactNode
  icone?: Icon
  teinte?: Teinte
  largeur?: 1 | 2
  variante?: 'clair' | 'marque'
  enTete?: ReactNode
  lien?: LinkProps
  children?: ReactNode
  className?: string
}) {
  const marque = variante === 'marque'
  const classes = cn(
    'group relative isolate flex min-h-[148px] flex-col overflow-hidden rounded-2xl p-4 sm:p-5',
    marque ? 'bg-marque text-white shadow-rouge' : 'bg-card text-foreground shadow-carte',
    largeur === 2 && 'col-span-2',
    lien &&
      'transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    className,
  )
  const contenu = (
    <>
      <div className="flex items-start justify-between gap-2">
        {icone && (
          <TuileIcone
            icone={icone}
            teinte={teinte}
            className={cn(marque && 'bg-white/20! shadow-none ring-1 ring-white/25')}
          />
        )}
        {enTete}
        {lien && !enTete && (
          <CaretRight
            className={cn('size-4 shrink-0', marque ? 'text-white/70' : 'text-muted-foreground/60')}
            weight="bold"
            aria-hidden
          />
        )}
      </div>
      <div className="mt-auto pt-3">
        {valeur !== undefined && (
          <p className="text-[30px] leading-none font-extrabold tracking-tight tabular-nums sm:text-[34px]">{valeur}</p>
        )}
        <p
          className={cn(
            'mt-1.5 text-[13px] leading-snug font-semibold',
            marque ? 'text-white/90' : 'text-muted-foreground',
          )}
        >
          {libelle}
        </p>
        {sousTitre && (
          <p className={cn('mt-0.5 text-xs', marque ? 'text-white/80' : 'text-muted-foreground')}>{sousTitre}</p>
        )}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </>
  )
  if (lien) {
    return (
      <Link {...lien} className={classes}>
        {contenu}
      </Link>
    )
  }
  return <section className={classes}>{contenu}</section>
}

export function GrilleWidgets({
  children,
  colonnes = 4,
  className,
}: {
  children: ReactNode
  colonnes?: 2 | 4
  className?: string
}) {
  return (
    <div className={cn('echelon grid grid-cols-2 gap-3 sm:gap-4', colonnes === 4 && 'lg:grid-cols-4', className)}>
      {children}
    </div>
  )
}
