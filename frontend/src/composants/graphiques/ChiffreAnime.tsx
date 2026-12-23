/**
 * ChiffreAnime — un nombre qui défile de 0 jusqu'à sa valeur quand il apparaît à l'écran
 * (immédiat si l'utilisateur a demandé moins d'animations). Les lecteurs d'écran lisent
 * directement la valeur finale.
 *
 * Props :
 * - `valeur: number` ;
 * - `format?: (n: number) => string` : affichage (par défaut : entier fr-FR) ;
 * - `duree?: number` : durée du défilement en ms ;
 * - `className`.
 */
import { cn } from '@/lib/utils'

import { useValeurAnimee, useVisible } from './animation'

const entier = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const formatParDefaut = (n: number) => entier.format(n)

export function ChiffreAnime({
  valeur,
  format = formatParDefaut,
  duree,
  className,
}: {
  valeur: number
  format?: (n: number) => string
  duree?: number
  className?: string
}) {
  const [ref, visible] = useVisible<HTMLSpanElement>()
  const affiche = useValeurAnimee(valeur, visible, duree)
  return (
    <span ref={ref} className={cn('tabular-nums', className)}>
      <span aria-hidden>{format(affiche)}</span>
      <span className="sr-only">{format(valeur)}</span>
    </span>
  )
}
