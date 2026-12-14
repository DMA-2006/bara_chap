/** Les services en tuiles colorées, à faire glisser. Toucher le service choisi l'enlève. */
import { SquaresFour } from '@phosphor-icons/react'

import { type Metier, METIERS } from '@/api/demandes'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { cn } from '@/lib/utils'

const TOUCHE =
  'flex w-[74px] shrink-0 flex-col items-center gap-1.5 rounded-xl pt-1.5 pb-1 text-center text-xs font-semibold transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function ChoixService({
  choisi,
  surChoix,
}: {
  choisi: Metier | undefined
  surChoix: (metier: Metier | undefined) => void
}) {
  return (
    <div
      role="group"
      aria-label="Service"
      className="-mx-4 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-5 lg:mx-0 lg:px-0"
    >
      <button type="button" aria-pressed={!choisi} onClick={() => surChoix(undefined)} className={TOUCHE}>
        <TuileIcone
          icone={SquaresFour}
          teinte={choisi ? 'gris' : 'marque'}
          taille="md"
          className={cn(!choisi && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}
        />
        Tous
      </button>
      {(Object.keys(METIERS) as Metier[]).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={choisi === m}
          onClick={() => surChoix(choisi === m ? undefined : m)}
          className={cn(TOUCHE, choisi && choisi !== m && 'text-muted-foreground')}
        >
          <TuileMetier metier={m} choisie={choisi === m} />
          <span className="w-full truncate px-0.5">{METIERS[m]}</span>
        </button>
      ))}
    </div>
  )
}
