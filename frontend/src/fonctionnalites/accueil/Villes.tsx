/**
 * Chercher par lieu : un sélecteur à deux segments (Grand Abidjan, Intérieur), puis 14 tuiles
 * de même taille. Au téléphone : deux rangées qui défilent à l'horizontale, calées sur chaque
 * colonne ; sur ordinateur : une grille de 7 × 2. Chaque tuile ouvre l'annuaire de ce lieu.
 */
import { Buildings, MapPin } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'
import { type CSSProperties, useState } from 'react'

import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { cn } from '@/lib/utils'

import { useCibles } from './cibles'
import { COULEURS_LIEUX, LIEUX } from './contenu'

type Zone = keyof typeof LIEUX

const SEGMENTS: readonly { zone: Zone; libelle: string }[] = [
  { zone: 'abidjan', libelle: 'Grand Abidjan' },
  { zone: 'interieur', libelle: 'Intérieur' },
]

function Segments({ zone, surChoix }: { zone: Zone; surChoix: (zone: Zone) => void }) {
  return (
    <div role="group" aria-label="Zone" className="inline-flex rounded-full bg-[#EFE9E6] p-1">
      {SEGMENTS.map((segment) => {
        const actif = segment.zone === zone
        return (
          <button
            key={segment.zone}
            type="button"
            aria-pressed={actif}
            onClick={() => surChoix(segment.zone)}
            className={cn(
              'h-10 rounded-full px-4 text-[14px] font-bold transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-5',
              actif
                ? 'bg-card text-foreground shadow-[0_2px_8px_-2px_rgb(60_30_20/0.25)]'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {segment.libelle}
          </button>
        )
      })}
    </div>
  )
}

export function SectionVilles() {
  const { rechercher } = useCibles()
  const [zone, setZone] = useState<Zone>('abidjan')
  const Pictogramme = zone === 'abidjan' ? MapPin : Buildings

  return (
    <section aria-labelledby="villes-titre" className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1 sm:mb-5">
        <h2 id="villes-titre" className="text-[24px] leading-tight font-bold tracking-tight sm:text-[30px]">
          Près de chez vous
        </h2>
        <Segments zone={zone} surChoix={setZone} />
      </div>
      <ul
        key={zone}
        className={cn(
          // Téléphone : 2 rangées qui défilent, la colonne suivante dépasse pour inviter au geste.
          '-mx-4 grid snap-x snap-mandatory scroll-px-4 auto-cols-[146px] grid-flow-col min-[380px]:auto-cols-[158px] grid-rows-2 gap-2.5 defile-x px-4 pt-1 pb-3 sm:-mx-6 sm:scroll-px-6 sm:auto-cols-[172px] sm:px-6 [&::-webkit-scrollbar]:hidden',
          'lg:mx-0 lg:grid-flow-row lg:grid-cols-7 lg:grid-rows-none lg:overflow-visible lg:px-0 lg:pb-0',
        )}
      >
        {LIEUX[zone].map((commune, rang) => {
          const { lien, onClick } = rechercher({ commune })
          const couleur = COULEURS_LIEUX[rang % COULEURS_LIEUX.length]
          return (
            <li key={commune} className="ville-tuile snap-start" style={{ '--rang': rang } as CSSProperties}>
              <Link
                {...lien}
                onClick={onClick}
                className="flex h-[58px] items-center gap-2 rounded-[18px] bg-card pr-2 pl-2 shadow-carte ring-1 ring-black/[0.03] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgb(60_30_20/0.4)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.96] active:bg-muted"
              >
                <span
                  className="flex size-[38px] shrink-0 items-center justify-center rounded-[12px] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]"
                  style={{ backgroundColor: couleur }}
                >
                  <Pictogramme weight="fill" className="size-5" aria-hidden />
                </span>
                <span className="line-clamp-2 min-w-0 flex-1 text-[14px] break-words hyphens-auto leading-[1.15] font-bold tracking-tight">
                  {libelleCommune(commune)}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
