/**
 * L'introduction, comme à l'ouverture d'une application : plein écran, quatre écrans que l'on
 * fait glisser au doigt (ou « Suivant »), une barre de progression façon « stories », le fond qui
 * change doucement de couleur, et des illustrations qui s'animent quand leur écran arrive.
 *
 * Props : `surFin` (« Commencer » ou « Passer »).
 */
import { ArrowRight } from '@phosphor-icons/react'
import { type KeyboardEvent, useRef, useState } from 'react'

import logo from '@/assets/logo-barachap.png'
import { Bouton } from '@/composants/ui/bouton'
import { cn } from '@/lib/utils'

import { ECRANS_INTRO } from './contenu'
import { IllustrationIntro } from './Illustrations'
import './intro.css'

function mouvementReduit(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function Introduction({ surFin }: { surFin: () => void }) {
  const piste = useRef<HTMLDivElement>(null)
  const [etape, setEtape] = useState(0)
  const derniere = etape === ECRANS_INTRO.length - 1

  function aller(indice: number) {
    const cible = Math.max(0, Math.min(ECRANS_INTRO.length - 1, indice))
    setEtape(cible)
    const element = piste.current
    if (element && typeof element.scrollTo === 'function') {
      element.scrollTo({ left: cible * element.clientWidth, behavior: mouvementReduit() ? 'auto' : 'smooth' })
    }
  }

  function surDefilement() {
    const element = piste.current
    if (!element || element.clientWidth === 0) return
    const indice = Math.round(element.scrollLeft / element.clientWidth)
    if (indice !== etape) setEtape(indice)
  }

  function surTouche(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight') aller(etape + 1)
    else if (e.key === 'ArrowLeft') aller(etape - 1)
    else return
    e.preventDefault()
  }

  return (
    <main
      aria-label="Découvrir BARA’CHAP"
      className="fixed inset-0 z-50 flex justify-center transition-colors duration-700 ease-out"
      style={{ background: ECRANS_INTRO[etape]?.fond }}
    >
      <div className="pt-sur pb-sur flex h-full w-full max-w-[480px] flex-col lg:max-w-6xl lg:py-8">
        <div className="flex shrink-0 items-center gap-3 px-5 pt-3">
          <img src={logo} alt="BARA’CHAP" className="h-7 w-auto" />
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {ECRANS_INTRO.map((ecran, i) => (
              <span
                key={ecran.titre}
                className="intro-segment h-1 flex-1 overflow-hidden rounded-full bg-foreground/10"
              >
                <span
                  className="block h-full rounded-full bg-foreground"
                  style={{ transform: `scaleX(${i <= etape ? 1 : 0})` }}
                />
              </span>
            ))}
          </div>
          <Bouton variante="discret" taille="petite" onClick={surFin} className="h-10 px-3 text-[15px]">
            Passer
          </Bouton>
        </div>

        <div
          ref={piste}
          onScroll={surDefilement}
          onKeyDown={surTouche}
          tabIndex={0}
          aria-roledescription="carrousel"
          aria-live="polite"
          className="flex min-h-0 flex-1 snap-x snap-mandatory defile-x focus-visible:outline-none"
        >
          {ECRANS_INTRO.map((ecran, i) => (
            <section
              key={ecran.titre}
              aria-roledescription="diapositive"
              aria-label={`${i + 1} sur ${ECRANS_INTRO.length}`}
              aria-hidden={i !== etape}
              className="flex w-full shrink-0 snap-center flex-col items-center gap-6 px-7 lg:flex-row lg:gap-16 lg:px-12"
            >
              {/* Seul l'écran actif s'anime : le revoir relance ses animations. */}
              <div className="flex min-h-0 w-full flex-1 items-center justify-center pt-2">
                {i === etape ? (
                  <IllustrationIntro key={`illustration-${etape}`} nom={ecran.illustration} />
                ) : (
                  <div className="intro-scene" />
                )}
              </div>
              <div
                key={i === etape ? `texte-${etape}` : undefined}
                className={cn(
                  'w-full space-y-3 pb-2 text-center lg:max-w-md lg:space-y-5 lg:text-left',
                  i === etape && 'intro-texte',
                )}
              >
                <h2 className="text-[30px] leading-[1.08] lg:text-[46px] font-extrabold tracking-tight text-balance">
                  {ecran.titre}
                </h2>
                <p className="text-[16px] leading-relaxed text-pretty text-muted-foreground lg:text-[19px]">
                  {ecran.texte}
                </p>
              </div>
            </section>
          ))}
        </div>

        <div className="shrink-0 px-6 pt-4 pb-6 lg:flex lg:justify-end lg:px-12">
          {derniere ? (
            <Bouton variante="marque" taille="grande" className="w-full animate-ressort lg:w-72" onClick={surFin}>
              Commencer
            </Bouton>
          ) : (
            <Bouton variante="sombre" taille="grande" className="w-full lg:w-72" onClick={() => aller(etape + 1)}>
              Suivant <ArrowRight className="size-5" weight="bold" aria-hidden />
            </Bouton>
          )}
        </div>
      </div>
    </main>
  )
}
