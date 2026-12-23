/**
 * Les blocs sous le héros : les services en tuiles colorées façon iOS, les trois étapes, la
 * confiance en trois pastilles et l'appel final. Des pictogrammes, des chiffres, peu de mots.
 */
import { ArrowRight, Briefcase, MagnifyingGlass } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'

import { type Metier, METIERS } from '@/api/demandes'
import { styleMetier } from '@/composants/icones-metiers'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { cn } from '@/lib/utils'

import { useCibles } from './cibles'
import { CONFIANCE, COULEUR_SERVICE, ETAPES, TOUS_LES_METIERS } from './contenu'
import mascotte from './mascotte.webp'

const CONTENEUR = 'mx-auto w-full max-w-6xl px-4 sm:px-6'
const CARTE = 'rounded-[24px] bg-card shadow-carte'

/** Les noms longs, coupés proprement sur deux lignes dans les tuiles (trait d'union conditionnel). */
const LIBELLE_COURT: Partial<Record<Metier, string>> = {
  climatisation: 'Clima\u00adtisation',
  informatique: 'Infor\u00admatique',
  groupe_electrogene: 'Groupe électro\u00adgène',
  electromenager: 'Électro\u00admé\u00adnager',
  videosurveillance: 'Vidéo\u00adsurveillance',
  demenagement: 'Démé\u00adnagement',
}

/** Au téléphone, un nom plus court quand le long ne tient pas sur deux lignes. */
const LIBELLE_TELEPHONE: Partial<Record<Metier, string>> = { groupe_electrogene: 'Électro\u00adgène' }

/** L'identifiant de l'appel final, que la barre d'action mobile surveille. */
export const ID_APPEL_FINAL = 'appel-final'

function TitreSection({ id, children, action }: { id: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4 px-1 sm:mb-5">
      <h2 id={id} className="text-[24px] leading-tight font-bold tracking-tight sm:text-[30px]">
        {children}
      </h2>
      {action}
    </div>
  )
}

/** Un carré arrondi coloré, pictogramme blanc (comme les Réglages iOS). */
function Carre({ couleur, children, className }: { couleur: string; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-[16px] text-white', className)}
      style={{
        backgroundColor: couleur,
        backgroundImage: 'linear-gradient(160deg, rgb(255 255 255 / 0.22), transparent 60%)',
      }}
    >
      {children}
    </span>
  )
}

export function SectionServices() {
  const { rechercher } = useCibles()
  return (
    <section aria-labelledby="services-titre" className={CONTENEUR}>
      <TitreSection id="services-titre">Tous les services</TitreSection>
      <ul
        className={cn(
          CARTE,
          'grid grid-cols-4 gap-x-1 gap-y-3 px-2 py-5 sm:grid-cols-6 sm:px-5 sm:py-7 lg:grid-cols-9 lg:gap-y-7',
        )}
      >
        {TOUS_LES_METIERS.map((metier, rang) => {
          const { icone: Pictogramme } = styleMetier(metier)
          const { lien, onClick } = rechercher({ metier })
          return (
            <li key={metier} className="apparition-enfant min-w-0" style={{ '--rang': rang } as CSSProperties}>
              <Link
                {...lien}
                onClick={onClick}
                className="group flex flex-col items-center gap-2 rounded-2xl px-0.5 py-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Carre
                  couleur={COULEUR_SERVICE[metier]}
                  className="size-[58px] shadow-[0_6px_14px_-8px_rgb(0_0_0/0.45)] transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-95 sm:size-16"
                >
                  <Pictogramme weight="fill" className="size-7 sm:size-8" aria-hidden />
                </Carre>
                <span className="line-clamp-2 min-h-[2lh] w-full text-center text-[11.5px] min-[380px]:text-[12px] leading-tight font-semibold sm:text-[13px]">
                  {LIBELLE_TELEPHONE[metier] ? (
                    <>
                      <span className="sm:hidden">{LIBELLE_TELEPHONE[metier]}</span>
                      <span className="hidden sm:inline">{LIBELLE_COURT[metier] ?? METIERS[metier]}</span>
                    </>
                  ) : (
                    (LIBELLE_COURT[metier] ?? METIERS[metier])
                  )}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function SectionEtapes() {
  return (
    <section aria-labelledby="etapes-titre" className={CONTENEUR}>
      <TitreSection id="etapes-titre">Comment ça marche</TitreSection>
      <ol className={cn(CARTE, 'relative grid gap-0 px-4 py-2 lg:grid-cols-3 lg:gap-6 lg:px-8 lg:py-9')}>
        {/* Le fil qui relie les étapes : vertical au téléphone, horizontal sur ordinateur. */}
        <span
          aria-hidden
          className="absolute top-12 bottom-12 left-[47px] w-0 border-l-2 border-dashed border-border lg:top-[74px] lg:right-[16.6%] lg:bottom-auto lg:left-[16.6%] lg:h-0 lg:w-auto lg:border-t-2 lg:border-l-0"
        />
        {ETAPES.map(({ icone: Pictogramme, couleur, titre, texte }, rang) => (
          <li
            key={titre}
            className="apparition-enfant relative flex items-center gap-4 py-3.5 lg:flex-col lg:gap-4 lg:py-0 lg:text-center"
            style={{ '--rang': rang * 2 } as CSSProperties}
          >
            <span className="relative shrink-0">
              <Carre
                couleur={couleur}
                className="size-[62px] rounded-[20px] shadow-[0_10px_22px_-12px_rgb(0_0_0/0.5)] ring-4 ring-card lg:size-[76px] lg:rounded-[24px]"
              >
                <Pictogramme weight="fill" className="size-8 lg:size-9" aria-hidden />
              </Carre>
              <span className="absolute -top-1.5 -right-1.5 flex size-7 items-center justify-center rounded-full bg-encre text-[13px] font-extrabold text-white ring-[3px] ring-card">
                {rang + 1}
              </span>
            </span>
            <div className="min-w-0">
              <h3 className="text-[18px] leading-tight font-bold tracking-tight lg:text-[20px]">{titre}</h3>
              <p className="mt-0.5 text-[14px] text-muted-foreground lg:text-[15px]">{texte}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function SectionConfiance() {
  return (
    <section aria-labelledby="confiance-titre" className={CONTENEUR}>
      <TitreSection id="confiance-titre">En toute confiance</TitreSection>
      <ul className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {CONFIANCE.map(({ icone: Pictogramme, couleur, titre, texte }, rang) => (
          <li
            key={titre}
            style={{ '--rang': rang } as CSSProperties}
            className={cn(
              CARTE,
              'apparition-enfant',
              'flex flex-col items-center gap-2.5 px-2 py-4 text-center sm:flex-row sm:gap-4 sm:p-5 sm:text-left',
            )}
          >
            <span
              className="flex size-12 sm:size-14 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: `${couleur}1F`, color: couleur }}
            >
              <Pictogramme weight="fill" className="size-6 sm:size-7" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] leading-tight font-bold sm:text-[16px]">{titre}</span>
              <span className="mt-0.5 hidden text-[14px] text-muted-foreground sm:block">{texte}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function AppelFinal() {
  const { espace, besoin, services } = useCibles()
  return (
    <section id={ID_APPEL_FINAL} aria-labelledby="appel-titre" className={CONTENEUR}>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-4">
        <div className={cn(CARTE, 'flex items-center gap-4 p-5 sm:gap-6 sm:p-8')}>
          <img
            src={mascotte}
            alt=""
            className="size-20 shrink-0 rounded-full bg-[#FFF1EE] object-contain p-1.5 sm:size-28"
          />
          <div className="min-w-0 flex-1">
            <h2 id="appel-titre" className="text-[22px] leading-tight font-bold tracking-tight sm:text-[28px]">
              Prêt&nbsp;? On s’en occupe.
            </h2>
            <Link
              {...besoin}
              className={cn(
                variantesBouton({ taille: 'grande' }),
                'accueil-bouton-marque mt-4 w-full shadow-rouge sm:w-auto sm:px-7',
              )}
            >
              <MagnifyingGlass weight="bold" className="size-5" aria-hidden />
              Trouver un pro
            </Link>
          </div>
        </div>
        {!espace && (
          <div className={cn(CARTE, 'flex items-center gap-4 p-5 sm:p-8')}>
            <Carre couleur="#1C1C1E" className="size-14">
              <Briefcase weight="fill" className="size-7" aria-hidden />
            </Carre>
            <div className="min-w-0 flex-1">
              <h3 className="text-[18px] leading-tight font-bold tracking-tight sm:text-[20px]">
                Vous êtes un pro&nbsp;?
              </h3>
              <Link
                {...services}
                className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-[#C8141B] underline-offset-4 hover:underline"
              >
                Proposer mes services
                <ArrowRight weight="bold" className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
