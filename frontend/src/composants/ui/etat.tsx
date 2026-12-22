import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import mascotteImage from '@/assets/logo-mascotte.png'
import { Icone3D } from '@/composants/Icone3D'
import type { NomIcone3D } from '@/composants/icones3d'
import { cn } from '@/lib/utils'

// Les squelettes vivent à part (léger : le routeur s'en sert dès le premier affichage).
export { Chargement, ChargementPage } from './squelette'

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
          <img
            src={mascotteImage}
            alt=""
            width={80}
            height={80}
            decoding="async"
            className="relative size-20 animate-flotte object-contain"
          />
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
