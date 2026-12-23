/**
 * Le héros de l'accueil : sur le dégradé de la marque, la promesse en deux lignes, les deux
 * actions, et un aperçu animé du radar intégré à l'application (la mascotte au centre, les pros
 * qui apparaissent autour). Aucun lien vers une carte externe : tout se passe dans l'app.
 */
import { ArrowRight, DownloadSimple, MapPin, MagnifyingGlass } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'
import type { CSSProperties } from 'react'

import { styleMetier } from '@/composants/icones-metiers'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { cn } from '@/lib/utils'

import { useCibles } from './cibles'
import { COULEUR_SERVICE, POINTS_RADAR } from './contenu'
import { proposerInstallation, useInstallation } from './installation'
import mascotte from './mascotte.webp'

/** L'identifiant des actions du héros, que la barre d'action mobile surveille. */
export const ID_ACTIONS = 'actions-heros'

function Pastille() {
  const installation = useInstallation()
  const style =
    'inline-flex h-8 items-center gap-1.5 rounded-full bg-white/15 px-3 text-[13px] font-semibold text-white ring-1 ring-white/25 ring-inset'
  if (installation === 'proposable') {
    return (
      <button
        type="button"
        onClick={() => void proposerInstallation()}
        className={cn(
          style,
          'transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none',
        )}
      >
        <DownloadSimple weight="bold" className="size-4" aria-hidden />
        Installer l’application
      </button>
    )
  }
  return (
    <p className={style}>
      <MapPin weight="fill" className="size-4" aria-hidden />
      Partout en Côte d’Ivoire
    </p>
  )
}

export function Heros() {
  const { espace, besoin, services } = useCibles()
  return (
    <section aria-labelledby="titre-accueil" className="px-3 sm:px-6">
      <div className="accueil-heros relative mx-auto max-w-6xl overflow-hidden rounded-[32px] text-white shadow-[0_24px_60px_-30px_rgb(226_27_35/0.7)] lg:rounded-[40px]">
        <div className="relative grid grid-cols-[minmax(0,1fr)] gap-2 px-5 pt-7 pb-12 sm:px-10 sm:pt-10 sm:pb-16 lg:grid-cols-2 lg:items-center lg:gap-6 lg:pt-14 lg:pb-24 lg:pr-8 lg:pl-14">
          <div className="accueil-arrivee">
            <Pastille />
            <h1
              id="titre-accueil"
              className="mt-5 text-[clamp(30px,9.4vw,38px)] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance sm:text-[52px] lg:text-[60px]"
            >
              Un besoin&nbsp;? Exposez-le.
              <span className="block text-white/85">Le bon pro arrive.</span>
            </h1>
            <p className="mt-4 max-w-md text-[16px] leading-snug text-balance font-medium text-white sm:text-[18px]">
              Des pros vérifiés, tout près de chez vous.
            </p>
            <div id={ID_ACTIONS} className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                {...besoin}
                className={cn(
                  variantesBouton({ variante: 'clair', taille: 'grande' }),
                  'h-[58px] w-full text-[17px] text-[#C8141B] shadow-[0_10px_30px_-10px_rgb(120_0_0/0.6)] sm:w-auto sm:px-7',
                )}
              >
                <MagnifyingGlass weight="bold" className="size-5" aria-hidden />
                Trouver un pro
              </Link>
              {!espace && (
                <Link
                  {...services}
                  className={cn(
                    variantesBouton({ variante: 'verre', taille: 'grande' }),
                    'h-[58px] w-full bg-white/12 text-[16px] ring-white/35 sm:w-auto',
                  )}
                >
                  Proposer mes services
                  <ArrowRight weight="bold" className="size-[18px]" aria-hidden />
                </Link>
              )}
            </div>
          </div>
          <ApercuRadar />
        </div>
      </div>
    </section>
  )
}

const ANNEAUX = [100, 74, 48] as const

/** Le radar, décoratif : cercles, faisceau, ondes, et les pros qui apparaissent un à un. */
function ApercuRadar() {
  return (
    <figure className="relative mx-auto w-full max-w-[290px] pt-5 pb-8 sm:max-w-[400px] lg:max-w-[460px] lg:py-0">
      <div className="relative aspect-square" aria-hidden>
        {ANNEAUX.map((taille) => (
          <span
            key={taille}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/30"
            style={{ width: `${taille}%`, height: `${taille}%` }}
          />
        ))}
        <span className="absolute inset-0 rounded-full bg-white/[0.06]" />
        <span className="radar-balayage absolute inset-0 rounded-full" />
        {[0, 1.2, 2.4].map((delai) => (
          <span
            key={delai}
            className="radar-onde absolute inset-0 rounded-full border-2 border-white/70"
            style={{ animationDelay: `${delai}s` }}
          />
        ))}
        {POINTS_RADAR.map(({ metier, x, y }, rang) => {
          const { icone: Pictogramme } = styleMetier(metier)
          const position: CSSProperties = { left: `${x}%`, top: `${y}%`, animationDelay: `${0.5 + rang * 0.55}s` }
          return (
            <span key={metier} className="radar-point absolute size-[13%] min-w-10" style={position}>
              <span
                className="radar-point-halo absolute inset-0 rounded-full bg-white"
                style={{ animationDelay: `${1 + rang * 0.55}s` }}
              />
              <span
                className="relative flex size-full items-center justify-center rounded-full shadow-[0_6px_16px_-4px_rgb(90_0_0/0.45)] ring-[3px] ring-white"
                style={{ backgroundColor: COULEUR_SERVICE[metier] }}
              >
                <Pictogramme weight="fill" className="size-[52%] text-white" />
              </span>
            </span>
          )
        })}
        <span className="absolute top-1/2 left-1/2 size-[34%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-white shadow-[0_12px_32px_-8px_rgb(90_0_0/0.55)] ring-4 ring-white/40">
          <img src={mascotte} alt="" className="absolute top-[12%] left-1/2 w-[92%] max-w-none -translate-x-1/2" />
        </span>
      </div>
      <figcaption className="absolute inset-x-0 bottom-1 flex justify-center lg:-bottom-5">
        <span className="accueil-arrivee inline-flex items-center gap-2 rounded-full bg-white py-2 pr-4 pl-2.5 text-[14px] font-bold text-foreground shadow-[0_12px_30px_-12px_rgb(90_0_0/0.55)] [animation-delay:3s]">
          <span className="relative flex size-2.5">
            <span className="absolute inset-0 animate-ping rounded-full bg-[#34C759] opacity-70" />
            <span className="relative size-2.5 rounded-full bg-[#34C759]" />
          </span>
          Des pros trouvés près de vous
        </span>
      </figcaption>
    </figure>
  )
}
