/**
 * Bienvenue — l'écran du premier lancement après connexion : 3 cartes illustrées que l'on fait
 * glisser (défilement natif à aimantation, flèches du clavier), très peu de texte, adaptées au
 * mode (client ou prestataire). « Passer » en haut, « Suivant » puis « C'est parti » en bas.
 *
 * Plein écran au téléphone, carte centrée sur ordinateur, sur `<dialog>` modal (focus piégé,
 * Échap = Passer). C'est la coque qui décide de l'afficher et le mémorise (memoire.ts).
 *
 * Props : `mode: 'client' | 'prestataire'`, `prenom?: string` (salutation de la 1re carte),
 * `surFin: () => void` (Passer, Échap ou « C'est parti »).
 */
import { ArrowRight } from '@phosphor-icons/react'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'

import { Bouton } from '@/composants/ui/bouton'
import { cn } from '@/lib/utils'

import { CARTES_BIENVENUE, type ModeGuide } from './contenu'
import { IllustrationBienvenue } from './Illustrations'

function mouvementReduit(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function Bienvenue({ mode, prenom, surFin }: { mode: ModeGuide; prenom?: string; surFin: () => void }) {
  const cartes = CARTES_BIENVENUE[mode]
  const dialogue = useRef<HTMLDialogElement>(null)
  const piste = useRef<HTMLDivElement>(null)
  const [etape, setEtape] = useState(0)
  const derniere = etape === cartes.length - 1

  useEffect(() => {
    const element = dialogue.current
    if (!element || element.open) return
    if (typeof element.showModal === 'function') element.showModal()
    else element.setAttribute('open', '')
    // Le focus va au carrousel (les flèches du clavier le font glisser), pas sur « Passer ».
    piste.current?.focus()
  }, [])

  function aller(indice: number) {
    const cible = Math.max(0, Math.min(cartes.length - 1, indice))
    const element = piste.current
    setEtape(cible)
    if (element && typeof element.scrollTo === 'function') {
      element.scrollTo({ left: cible * element.clientWidth, behavior: mouvementReduit() ? 'auto' : 'smooth' })
    }
  }

  function surDefilement() {
    const element = piste.current
    if (!element || element.clientWidth === 0) return
    setEtape(Math.round(element.scrollLeft / element.clientWidth))
  }

  function surTouche(evenement: KeyboardEvent<HTMLDivElement>) {
    if (evenement.key === 'ArrowRight') aller(etape + 1)
    else if (evenement.key === 'ArrowLeft') aller(etape - 1)
    else return
    evenement.preventDefault()
  }

  return (
    <dialog
      ref={dialogue}
      aria-label="Bienvenue sur BARA’CHAP"
      onCancel={(e) => {
        e.preventDefault()
        surFin()
      }}
      className={cn(
        'm-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-background p-0 text-foreground open:flex',
        'sm:m-auto sm:h-[min(760px,92dvh)] sm:max-w-[440px] sm:animate-ressort sm:rounded-[32px] sm:shadow-flottant',
      )}
    >
      <div className="pt-sur pb-sur relative flex w-full flex-col">
        {/* Un halo chaud derrière les dessins. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[58%] bg-[radial-gradient(120%_80%_at_50%_0%,rgb(255_138_31/0.18),rgb(226_27_35/0.08)_45%,transparent_75%)]"
        />
        <div className="relative flex h-14 shrink-0 items-center justify-between px-4">
          <span className="text-sm font-bold text-muted-foreground tabular-nums" aria-live="polite">
            <span className="sr-only">Étape </span>
            {etape + 1}/{cartes.length}
          </span>
          <Bouton variante="discret" taille="petite" onClick={surFin} className="h-11 px-4 text-[15px] text-primary">
            Passer
          </Bouton>
        </div>

        <div
          ref={piste}
          onScroll={surDefilement}
          onKeyDown={surTouche}
          tabIndex={0}
          aria-roledescription="carrousel"
          className="relative flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] focus-visible:outline-none [&::-webkit-scrollbar]:hidden"
        >
          {cartes.map((carte, i) => (
            <section
              key={carte.titre}
              aria-roledescription="diapositive"
              aria-label={`${i + 1} sur ${cartes.length}`}
              aria-hidden={i !== etape}
              className="flex w-full shrink-0 snap-center flex-col items-center justify-center gap-4 px-7"
            >
              <div className="flex w-full max-w-[290px] items-center justify-center">
                {Math.abs(i - etape) <= 1 && <IllustrationBienvenue nom={carte.illustration} />}
              </div>
              <div className="w-full max-w-sm space-y-2.5 pb-4 text-center">
                {i === 0 && prenom && <p className="text-[15px] font-bold text-primary">Bonjour {prenom} !</p>}
                <h2 className="text-[28px] leading-[1.12] font-extrabold tracking-tight text-balance">{carte.titre}</h2>
                <p className="text-base leading-relaxed text-pretty text-muted-foreground">{carte.texte}</p>
              </div>
            </section>
          ))}
        </div>

        <div className="relative shrink-0 space-y-5 px-6 pt-2 pb-6">
          <div className="flex justify-center gap-1">
            {cartes.map((carte, i) => (
              <button
                key={carte.titre}
                type="button"
                onClick={() => aller(i)}
                aria-label={`Aller à l’étape ${i + 1}`}
                aria-current={i === etape ? 'step' : undefined}
                className="flex h-8 items-center justify-center rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    'block h-2 rounded-full transition-all duration-300',
                    i === etape ? 'w-6 bg-primary' : 'w-2 bg-foreground/15',
                  )}
                />
              </button>
            ))}
          </div>
          {derniere ? (
            <Bouton variante="marque" taille="grande" className="w-full" onClick={surFin}>
              C’est parti
            </Bouton>
          ) : (
            <Bouton taille="grande" className="w-full" onClick={() => aller(etape + 1)}>
              Suivant <ArrowRight className="size-5" weight="bold" aria-hidden />
            </Bouton>
          )}
        </div>
      </div>
    </dialog>
  )
}
