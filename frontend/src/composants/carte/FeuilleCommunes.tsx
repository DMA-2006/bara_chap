/**
 * FeuilleCommunes — « Choisir ma commune » dans une feuille : les 13 communes d'Abidjan en
 * grosses touches, puis les villes de l'intérieur. Le repli quand le GPS est refusé.
 *
 *   <FeuilleCommunes ouverte={o} surFermeture={() => setO(false)} surChoix={(c) => …} choisie="yopougon" />
 *
 * `surChoix(commune)` reçoit le code de la commune ; son centre est dans
 * `CENTRES_COMMUNES[commune]` (`@/lib/geo/centres-communes`). La feuille se ferme après le choix.
 */
import { Buildings, Check, MapPin } from '@phosphor-icons/react'

import type { Commune } from '@/api/types'
import { Feuille } from '@/composants/ui/feuille'
import { cn } from '@/lib/utils'
import { COMMUNES, COMMUNES_ABIDJAN } from '@/lib/validation'

const ABIDJAN = new Set<string>(COMMUNES_ABIDJAN)
const INTERIEUR = (Object.keys(COMMUNES) as Commune[]).filter((c) => !ABIDJAN.has(c))

function Touche({ commune, choisie, surChoix }: { commune: Commune; choisie: boolean; surChoix: () => void }) {
  return (
    <button
      type="button"
      onClick={surChoix}
      aria-pressed={choisie}
      className={cn(
        'flex min-h-12 items-center justify-between gap-2 rounded-xl px-3.5 text-left text-[15px] font-semibold transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        choisie ? 'bg-primary text-white shadow-rouge' : 'bg-muted hover:bg-border/70',
      )}
    >
      <span className="truncate">{COMMUNES[commune].replace(/^Abidjan · /, '')}</span>
      {choisie && <Check className="size-4 shrink-0" weight="bold" aria-hidden />}
    </button>
  )
}

export function FeuilleCommunes({
  ouverte,
  surFermeture,
  surChoix,
  choisie,
  titre = 'Choisir ma commune',
}: {
  ouverte: boolean
  surFermeture: () => void
  surChoix: (commune: Commune) => void
  choisie?: Commune | null | undefined
  titre?: string
}) {
  const choisir = (c: Commune) => {
    surChoix(c)
    surFermeture()
  }
  return (
    <Feuille ouverte={ouverte} surFermeture={surFermeture} titre={titre} description="On cherche autour de son centre.">
      <div className="space-y-5">
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 px-1 text-[13px] font-bold tracking-wide text-muted-foreground uppercase">
            <Buildings className="size-4" weight="fill" aria-hidden /> Abidjan
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {COMMUNES_ABIDJAN.map((c) => (
              <Touche key={c} commune={c} choisie={choisie === c} surChoix={() => choisir(c)} />
            ))}
          </div>
        </section>
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 px-1 text-[13px] font-bold tracking-wide text-muted-foreground uppercase">
            <MapPin className="size-4" weight="fill" aria-hidden /> Intérieur du pays
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {INTERIEUR.map((c) => (
              <Touche key={c} commune={c} choisie={choisie === c} surChoix={() => choisir(c)} />
            ))}
          </div>
        </section>
      </div>
    </Feuille>
  )
}
