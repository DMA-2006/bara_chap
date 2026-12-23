/**
 * Le disque du radar, purement visuel (le texte à côté dit la même chose) : anneaux qui
 * clignotent, salves d'ondes lumineuses depuis « Vous », faisceau qui tourne, signaux qui
 * s'allument et s'éteignent ; chaque pro détecté s'allume à sa place réelle (cap et distance)
 * avec un écho de la couleur de son service. `calme` : la recherche est finie, le faisceau
 * s'éteint et les ondes ralentissent. `mini` : la version du bouton de l'annuaire.
 */
import type { CSSProperties } from 'react'

import type { PrestataireResume } from '@/api/annuaire'
import type { Metier } from '@/api/demandes'
import mascotte from '@/assets/logo-mascotte.png'
import { styleMetier } from '@/composants/icones-metiers'
import { cn } from '@/lib/utils'

import { PhotoPrestataire } from '../PhotoPrestataire'
import { metierAffiche } from '../presentation'
import type { PlaceRadar } from './placement'
import './radar.css'

/** Les signaux qui clignotent : position (% du disque) et décalage (s), fixés une fois pour toutes. */
const SIGNAUX: readonly (readonly [number, number, number])[] = [
  [28, 22, 0.1],
  [71, 18, 1.3],
  [84, 44, 0.6],
  [77, 73, 1.9],
  [58, 86, 0.9],
  [31, 80, 2.2],
  [15, 58, 1.6],
  [19, 34, 0.3],
  [44, 12, 2.0],
  [63, 34, 0.75],
  [37, 64, 1.45],
  [66, 59, 2.4],
  [50, 30, 1.1],
  [88, 60, 0.45],
]

export type ProSurRadar = { pro: PrestataireResume; place: PlaceRadar }

export function DisqueRadar({
  pros = [],
  metier,
  emet = true,
  calme = false,
  echelle,
  mini = false,
  className,
}: {
  /** Les pros déjà détectés, du plus proche au plus loin. */
  pros?: readonly ProSurRadar[]
  metier?: Metier | undefined
  /** Ondes, faisceau et signaux en marche. */
  emet?: boolean
  /** La recherche est finie : le radar s'apaise. */
  calme?: boolean
  /** Ce que couvre le bord du cercle (« 5 km »). */
  echelle?: string | undefined
  mini?: boolean
  className?: string
}) {
  const anneaux = mini ? [0.55, 1] : [0.25, 0.5, 0.75, 1]
  return (
    <div
      aria-hidden
      className={cn(
        'relative shrink-0 select-none',
        mini ? 'radar-mini' : 'radar-disque',
        calme && 'radar-calme',
        className,
      )}
    >
      {/* Le fond du disque : un peu plus clair au centre. */}
      <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgb(255_255_255/0.16),rgb(255_255_255/0.04)_62%,transparent_72%)]" />
      {!mini && (
        <>
          <span className="radar-graduations absolute -inset-[3%] rounded-full" />
          <span className="radar-croix absolute inset-[2%] rounded-full" />
        </>
      )}
      {anneaux.map((part, i) => (
        <span
          key={part}
          className="radar-anneau absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ width: `${part * 100}%`, height: `${part * 100}%`, animationDelay: `${0.12 + i * 0.22}s` }}
        />
      ))}

      {emet && (
        <>
          <span className="radar-faisceau absolute inset-0 rounded-full" />
          <span className="absolute inset-0">
            <span className="radar-onde absolute inset-0 rounded-full" />
            <span className="radar-onde absolute inset-0 rounded-full" />
            <span className="radar-onde absolute inset-0 rounded-full" />
          </span>
          {!mini &&
            SIGNAUX.map(([x, y, delai]) => (
              <span
                key={`${x}-${y}`}
                className="radar-signal absolute"
                style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delai}s` }}
              />
            ))}
        </>
      )}

      {echelle && !mini && (
        <span
          key={echelle}
          className="radar-trouve absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/18 px-2.5 py-0.5 text-[12px] font-bold text-white ring-1 ring-white/30 backdrop-blur-sm"
        >
          {echelle}
        </span>
      )}

      {/* « Vous », au centre : la mascotte, et un halo qui s'allume à chaque salve. */}
      <span
        className={cn(
          'radar-halo absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full',
          mini ? 'size-[62%]' : 'size-[34%]',
          !emet && '[animation:none] opacity-40',
        )}
      />
      <span
        className={cn(
          'absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_8px_24px_-6px_rgb(40_0_0/0.7)]',
          mini ? 'size-[44%] ring-2 ring-white/50' : 'size-[17%] ring-4 ring-white/35',
        )}
      >
        <img src={mascotte} alt="" className="size-[82%] object-contain" />
      </span>

      {pros.map(({ pro, place }) => (
        <PointPro key={pro.id} pro={pro} place={place} metier={metier} />
      ))}
    </div>
  )
}

/** Un pro détecté : écho, puis sa photo (ou ses initiales) cerclée de la couleur de son service. */
function PointPro({ pro, place, metier }: { pro: PrestataireResume; place: PlaceRadar; metier: Metier | undefined }) {
  const { teinte } = styleMetier(metierAffiche(pro.metiers, metier))
  const position = { left: `${50 + place.x * 50}%`, top: `${50 + place.y * 50}%` }
  return (
    <span className="absolute z-[1] size-[12%] -translate-x-1/2 -translate-y-1/2" style={position}>
      <span className="radar-echo absolute -inset-[10%] rounded-full" style={{ backgroundColor: teinte }} />
      <span className="radar-echo absolute -inset-[10%] rounded-full ring-2 ring-white/70" />
      <span className="radar-trouve absolute inset-0 block">
        <span
          className="radar-lueur block size-full rounded-full"
          style={{ '--lueur': `${teinte}99`, backgroundColor: teinte, padding: 3 } as CSSProperties}
        >
          <PhotoPrestataire prestataire={pro} className="size-full text-[13px] ring-0 lg:text-base" />
        </span>
      </span>
    </span>
  )
}
