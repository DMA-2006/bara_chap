/** Une rangée de puces : un seul choix à la fois, défile sur mobile. */
import { cn } from '@/lib/utils'

export function PucesFiltre<T extends string | undefined>({
  libelle,
  options,
  valeur,
  surChoix,
}: {
  libelle: string
  options: readonly { valeur: T; libelle: string }[]
  valeur: T
  surChoix: (valeur: T) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label={libelle}
      className="defile-x -mx-4 flex gap-2 px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {options.map((o) => (
        <button
          key={o.libelle}
          type="button"
          role="radio"
          aria-checked={valeur === o.valeur}
          onClick={() => surChoix(o.valeur)}
          className={cn(
            'inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            valeur === o.valeur
              ? 'bg-foreground text-background'
              : 'bg-card text-foreground shadow-carte hover:bg-muted',
          )}
        >
          {o.libelle}
        </button>
      ))}
    </div>
  )
}
