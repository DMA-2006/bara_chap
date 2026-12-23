/**
 * Feuille — une feuille d'action (bottom sheet) accessible, sur `<dialog>` natif : elle monte du
 * bas au téléphone (coins arrondis, poignée, léger ressort) et s'ouvre au centre sur ordinateur.
 * Le focus est piégé par le navigateur, Échap et un toucher sur le fond la ferment, le focus revient
 * ensuite à l'élément qui l'a ouverte. À la fermeture, elle redescend (le fond s'éclaircit) avant
 * de quitter l'écran ; au téléphone, on peut aussi la tirer vers le bas par sa poignée.
 *
 * Props :
 * - `ouverte: boolean` et `surFermeture: () => void` (contrôlée par le parent) ;
 * - `titre: ReactNode` (nom accessible de la feuille) ; `description?: ReactNode` ;
 * - `children` : le contenu (défile si trop long) ;
 * - `pied?: ReactNode` : les boutons du bas, toujours visibles ;
 * - `className` : appliqué au panneau.
 */
import { X } from '@phosphor-icons/react'
import { type PointerEvent, type ReactNode, useEffect, useEffectEvent, useId, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

/** Au-delà, un glissement vers le bas ferme la feuille (px, ou px/ms pour un geste vif). */
const SEUIL_GLISSEMENT = 96
const SEUIL_VITESSE = 0.5
/** Filet de sécurité si l'animation de sortie ne se termine pas (onglet en arrière-plan…). */
const DUREE_MAX_SORTIE = 400

interface Contenu {
  titre: ReactNode
  description?: ReactNode
  children?: ReactNode
  pied?: ReactNode
  className?: string | undefined
}

export function Feuille({
  ouverte,
  surFermeture,
  titre,
  description,
  children,
  pied,
  className,
}: {
  ouverte: boolean
  surFermeture: () => void
  titre: ReactNode
  description?: ReactNode
  children?: ReactNode
  pied?: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const { panneau, glisser } = useGlissement(surFermeture)
  // Affichée tant qu'elle est ouverte ou qu'elle joue sa sortie.
  const [rendue, setRendue] = useState(ouverte)
  const [sortie, setSortie] = useState(false)
  // Pendant la sortie, on garde le dernier contenu affiché : le parent a souvent déjà tout vidé.
  const [dernier, setDernier] = useState<Contenu>({ titre, description, children, pied, className })
  if (ouverte && !rendue) setRendue(true)
  if (ouverte && sortie) setSortie(false)
  if (!ouverte && rendue && !sortie) setSortie(true)
  const contenu: Contenu = ouverte ? { titre, description, children, pied, className } : dernier
  if (ouverte && (dernier.titre !== titre || dernier.children !== children || dernier.pied !== pied)) {
    setDernier({ titre, description, children, pied, className })
  }

  useEffect(() => {
    const dialogue = ref.current
    if (!dialogue || !ouverte || dialogue.open) return
    if (typeof dialogue.showModal === 'function') dialogue.showModal()
    else dialogue.setAttribute('open', '')
  }, [ouverte])

  const terminerDepuisEffet = useEffectEvent(() => terminerSortie())
  useEffect(() => {
    if (!sortie) return
    if (sansAnimation()) {
      terminerDepuisEffet()
      return
    }
    const minuterie = window.setTimeout(terminerDepuisEffet, DUREE_MAX_SORTIE)
    return () => window.clearTimeout(minuterie)
  }, [sortie])

  function terminerSortie() {
    const dialogue = ref.current
    if (dialogue?.open) {
      if (typeof dialogue.close === 'function') dialogue.close()
      else dialogue.removeAttribute('open')
    }
    // Le panneau quitte l'écran : ses styles de glissement partent avec lui.
    setSortie(false)
    setRendue(false)
  }

  const { titre: t, description: d, children: enfants, pied: p, className: c } = contenu

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titre`}
      aria-describedby={d ? `${id}-description` : undefined}
      data-sortie={sortie ? '' : undefined}
      onCancel={(e) => {
        e.preventDefault()
        surFermeture()
      }}
      onClick={(e) => {
        // Un toucher sur le fond (le <dialog> lui-même, hors du panneau) ferme la feuille.
        if (e.target === e.currentTarget) surFermeture()
      }}
      className={cn(
        'feuille m-0 max-h-none max-w-none overflow-visible bg-transparent p-0 text-foreground open:flex',
        'fixed inset-x-0 top-auto bottom-0 w-full items-end justify-center',
        'sm:inset-0 sm:h-full sm:items-center sm:p-6',
        sortie && 'pointer-events-none',
      )}
    >
      {rendue && (
        <div
          ref={panneau}
          className="feuille-panneau relative w-full will-change-transform sm:max-w-md"
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && sortie) terminerSortie()
          }}
        >
          {/* Sous le panneau : masque le dépassement du ressort à l'ouverture. */}
          <div aria-hidden className="absolute inset-x-0 top-[calc(100%-1px)] h-16 bg-card sm:hidden" />
          <div
            className={cn(
              'relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-card shadow-flottant',
              'sm:max-h-[80dvh] sm:rounded-[28px]',
              c,
            )}
          >
            <div className="shrink-0 touch-none sm:touch-auto" {...glisser}>
              <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-border sm:hidden" />
              <div className="flex items-start gap-3 px-5 pt-3 pb-2 sm:px-6 sm:pt-6">
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 id={`${id}-titre`} className="text-xl font-bold tracking-tight">
                    {t}
                  </h2>
                  {d && (
                    <p id={`${id}-description`} className="text-[15px] leading-relaxed text-muted-foreground">
                      {d}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={surFermeture}
                  aria-label="Fermer"
                  className="group -mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none"
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground transition-[color,transform] duration-150 group-hover:text-foreground group-active:scale-90 group-focus-visible:ring-2 group-focus-visible:ring-ring">
                    <X className="size-4" weight="bold" aria-hidden />
                  </span>
                </button>
              </div>
            </div>
            {enfants && (
              <div className="min-h-0 flex-1 overscroll-contain overflow-y-auto px-5 pt-2 pb-5 sm:px-6">{enfants}</div>
            )}
            {p && (
              <div className="pb-sur shrink-0 border-t border-border/70 bg-card px-5 pt-3 sm:px-6 sm:pb-6">
                <div className="flex flex-col gap-2 pb-3 sm:flex-row-reverse sm:pb-0">{p}</div>
              </div>
            )}
            {!p && <div className="pb-sur shrink-0" />}
          </div>
        </div>
      )}
    </dialog>
  )
}

/** Mouvements réduits demandés, ou navigateur sans `matchMedia` (tests) : on ferme tout de suite. */
function sansAnimation(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Tirer la feuille vers le bas par son en-tête (téléphone) : elle suit le doigt, se referme si on
 * la tire assez loin ou d'un geste vif, sinon reprend sa place.
 */
function useGlissement(surFermeture: () => void) {
  const panneau = useRef<HTMLDivElement>(null)
  const geste = useRef<{ y0: number; t0: number; dy: number; capture: boolean } | null>(null)

  function placer(dy: number, anime: boolean) {
    const el = panneau.current
    if (!el) return
    el.style.transition = anime ? 'transform 0.28s cubic-bezier(0.2, 1.1, 0.36, 1)' : 'none'
    el.style.transform = dy > 0 ? `translateY(${dy}px)` : ''
  }

  const glisser = {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerType === 'mouse' || sansAnimation() || window.matchMedia('(min-width: 40rem)').matches) return
      geste.current = { y0: e.clientY, t0: performance.now(), dy: 0, capture: false }
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const g = geste.current
      if (!g) return
      g.dy = Math.max(0, e.clientY - g.y0)
      // On ne capture qu'une fois le geste lancé : un simple toucher sur « Fermer » reste un clic.
      if (!g.capture && g.dy > 6) {
        g.capture = true
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      if (g.capture) placer(g.dy, false)
    },
    onPointerUp() {
      const g = geste.current
      geste.current = null
      if (!g?.capture) return
      const vitesse = g.dy / Math.max(1, performance.now() - g.t0)
      if (g.dy > SEUIL_GLISSEMENT || vitesse > SEUIL_VITESSE) {
        // La sortie repart de là où le doigt a laissé la feuille.
        panneau.current?.style.setProperty('--feuille-depart', `${g.dy}px`)
        surFermeture()
      } else {
        placer(0, true)
      }
    },
    onPointerCancel() {
      geste.current = null
      placer(0, true)
    },
  }
  return { panneau, glisser }
}
