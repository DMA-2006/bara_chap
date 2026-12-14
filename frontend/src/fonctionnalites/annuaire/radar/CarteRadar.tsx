/**
 * Le radar posé sur une vraie carte : le cercle reste au milieu de l'écran, la carte zoome
 * dessous jusqu'à ce qu'il couvre `rayon_km` autour de `centre`. Faisceau, ondes, mascotte au
 * centre (« Vous »), pros à leur place. Purement visuel : le texte à côté dit la même chose.
 */
import { lazy, Suspense } from 'react'

import mascotte from '@/assets/logo-mascotte.png'
import { cn } from '@/lib/utils'

import type { ProprietesFond } from './FondRadar'
import './radar.css'

const FondRadar = lazy(() => import('./FondRadar'))

export function CarteRadar({
  etiquette,
  balaie = true,
  className,
  ...fond
}: ProprietesFond & {
  /** Le rayon écrit au bord du cercle (« 3 km »). */
  etiquette?: string | undefined
  /** Faisceau et ondes en marche. */
  balaie?: boolean
  className?: string
}) {
  return (
    <div className={cn('radar-cadre relative isolate overflow-hidden bg-[#ece6df]', className)}>
      <Suspense fallback={null}>
        <FondRadar {...fond} />
      </Suspense>

      <div className="radar-cercle pointer-events-none absolute top-1/2 left-1/2 z-[1]" aria-hidden>
        {/* Hors du cercle, la carte s'assombrit : on voit où l'on cherche. */}
        <span className="absolute inset-0 rounded-full shadow-[0_0_0_200vmax_rgb(40_16_12/0.34)] ring-[3px] ring-primary" />
        <span className="absolute inset-[22%] rounded-full ring-1 ring-primary/35" />
        {balaie && (
          <>
            <span className="radar-onde absolute inset-0 rounded-full ring-[3px] ring-primary/60" />
            <span className="radar-onde absolute inset-0 rounded-full ring-[3px] ring-primary/60" />
            <span className="radar-faisceau absolute inset-0 rounded-full" />
          </>
        )}
      </div>

      <div className="radar-cercle pointer-events-none absolute top-1/2 left-1/2 z-[3]" aria-hidden>
        {etiquette && (
          <span
            key={etiquette}
            className="radar-trouve absolute -top-3.5 left-1/2 -ml-12 w-24 rounded-full bg-primary py-1 text-center text-[13px] font-bold text-white shadow-flottant"
          >
            {etiquette}
          </span>
        )}
        <span className="absolute top-1/2 left-1/2 flex size-[16%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_8px_22px_-6px_rgb(60_0_0/0.6)] ring-[3px] ring-primary">
          <img src={mascotte} alt="" className="size-[80%] object-contain" />
        </span>
      </div>
    </div>
  )
}
