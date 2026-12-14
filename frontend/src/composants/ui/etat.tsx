import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import mascotteImage from '@/assets/logo-mascotte.png'
import { Icone3D } from '@/composants/Icone3D'
import type { NomIcone3D } from '@/composants/icones3d'
import { cn } from '@/lib/utils'

/** Des blocs gris qui pulsent, le temps que les données arrivent. */
export function Chargement({ lignes = 3, className }: { lignes?: number; className?: string }) {
  return (
    <div role="status" aria-label="Chargement…" className={cn('space-y-3', className)}>
      {Array.from({ length: lignes }, (_, i) => (
        <div
          key={i}
          className="h-[72px] animate-pulse rounded-2xl bg-card shadow-carte"
          style={{ animationDelay: `${i * 120}ms` }}
        >
          <div className="flex h-full items-center gap-4 px-4">
            <div className="size-10 rounded-full bg-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-2/5 rounded-full bg-muted" />
              <div className="h-3 w-3/4 rounded-full bg-muted" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * EtatVide — un écran ou une liste vide qui dit quoi faire : une illustration, une phrase, une
 * action (un bouton). Props :
 * - `titre: string` ; `texte?: ReactNode` (une phrase) ; `action?: ReactNode` ; `className` ;
 * - l'illustration, au choix : `mascotte?: boolean` (la mascotte BARA'CHAP qui flotte, pour les
 *   grands moments : premier écran vide, succès), `illustration?: NomIcone3D` (pictogramme) ou
 *   `icone?: Icon` (Phosphor) — dans un rond rouge doux.
 */
export function EtatVide({
  icone: Icone,
  illustration,
  mascotte = false,
  titre,
  texte,
  action,
  className,
}: {
  icone?: Icon
  illustration?: NomIcone3D
  mascotte?: boolean
  titre: string
  texte?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex animate-apparition flex-col items-center gap-2 rounded-2xl bg-card px-6 py-10 text-center shadow-carte',
        className,
      )}
    >
      {mascotte ? (
        <span className="relative mb-2 flex size-24 items-center justify-center">
          <span aria-hidden className="absolute inset-2 rounded-full bg-primary-doux" />
          <img src={mascotteImage} alt="" className="relative size-20 animate-flotte object-contain" />
        </span>
      ) : illustration ? (
        <span className="mb-2 flex size-16 items-center justify-center rounded-full bg-primary-doux">
          <Icone3D nom={illustration} className="size-8 text-primary" />
        </span>
      ) : (
        Icone && (
          <span className="mb-2 flex size-16 items-center justify-center rounded-full bg-primary-doux text-primary">
            <Icone className="size-8" weight="duotone" aria-hidden />
          </span>
        )
      )}
      <p className="text-[17px] font-bold tracking-tight">{titre}</p>
      {texte && <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{texte}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  )
}
