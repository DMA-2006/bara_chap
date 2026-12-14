/**
 * ActionRonde — une action à la Wave : une icône dans un rond, un libellé court dessous.
 * RangeeActions — la rangée qui les aligne (4 au plus, colonnes égales).
 *
 * ActionRonde, props :
 * - `icone: Icon` (Phosphor) et `libelle: string` (court : « Signaler », « Payer ») ;
 * - soit `lien` (props d'un `Link` TanStack : `{ to: '/client/demandes/nouvelle', search: … }`),
 *   soit `onClick` (alors c'est un `<button>`) ;
 * - `variante?: 'clair' | 'sombre' | 'plein'` : rond blanc à icône rouge sur fond clair (par
 *   défaut), rond blanc translucide sur une `CarteHero` (dégradé ou encre), ou rond en dégradé
 *   signature pour l'action phare ;
 * - `badge?: number` : une pastille de compteur (rien à 0) ; `disabled?: boolean` ; `className`.
 *
 * RangeeActions, props : `children` (des `ActionRonde`), `className`.
 */
import type { Icon } from '@phosphor-icons/react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type Variante = 'clair' | 'sombre' | 'plein'

const ROND: Readonly<Record<Variante, string>> = {
  clair: 'bg-card text-primary shadow-carte group-hover:bg-primary-doux',
  sombre: 'bg-white/20 text-white ring-1 ring-white/25 ring-inset group-hover:bg-white/30',
  plein: 'bg-marque text-white shadow-rouge group-hover:brightness-105',
}

const TEXTE: Readonly<Record<Variante, string>> = {
  clair: 'text-foreground',
  sombre: 'text-white',
  plein: 'text-foreground',
}

type Commun = {
  icone: Icon
  libelle: string
  variante?: Variante
  badge?: number
  className?: string
}

type Props = Commun &
  ({ lien: LinkProps; onClick?: never; disabled?: never } | { lien?: never; onClick: () => void; disabled?: boolean })

export function ActionRonde({ icone: Icone, libelle, variante = 'clair', badge, className, ...reste }: Props) {
  const classes = cn(
    'group flex min-w-0 flex-col items-center gap-2 rounded-2xl p-1 text-center transition-opacity focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
    className,
  )
  const contenu = (
    <>
      <span
        className={cn(
          'relative flex size-14 items-center justify-center rounded-full transition-all duration-150 group-active:scale-[0.96] group-focus-visible:ring-2 group-focus-visible:ring-offset-2',
          variante === 'sombre'
            ? 'group-focus-visible:ring-white group-focus-visible:ring-offset-0'
            : 'group-focus-visible:ring-ring group-focus-visible:ring-offset-background',
          ROND[variante],
        )}
      >
        <Icone className="size-6" weight={variante === 'sombre' ? 'bold' : 'fill'} aria-hidden />
        {badge !== undefined && badge > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground tabular-nums ring-2 ring-white">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      <span className={cn('w-full truncate text-xs font-semibold', TEXTE[variante])}>{libelle}</span>
    </>
  )

  if (reste.lien) {
    return (
      <Link {...reste.lien} className={classes}>
        {contenu}
      </Link>
    )
  }
  return (
    <button type="button" onClick={reste.onClick} disabled={reste.disabled} className={classes}>
      {contenu}
    </button>
  )
}

export function RangeeActions({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid max-w-lg auto-cols-fr grid-flow-col gap-2', className)}>{children}</div>
}
