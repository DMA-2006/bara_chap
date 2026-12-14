/**
 * Feuille — une feuille d'action (bottom sheet) accessible, sur `<dialog>` natif : elle monte du
 * bas au téléphone (coins arrondis, poignée), et s'ouvre au centre sur ordinateur. Le focus est
 * piégé par le navigateur, Échap et un toucher sur le fond la ferment, le focus revient ensuite
 * à l'élément qui l'a ouverte.
 *
 * Props :
 * - `ouverte: boolean` et `surFermeture: () => void` (contrôlée par le parent) ;
 * - `titre: ReactNode` (nom accessible de la feuille) ; `description?: ReactNode` ;
 * - `children` : le contenu (défile si trop long) ;
 * - `pied?: ReactNode` : les boutons du bas, toujours visibles ;
 * - `className` : appliqué au panneau.
 */
import { X } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useId, useRef } from 'react'

import { cn } from '@/lib/utils'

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

  useEffect(() => {
    const dialogue = ref.current
    if (!dialogue) return
    if (ouverte && !dialogue.open) {
      if (typeof dialogue.showModal === 'function') dialogue.showModal()
      else dialogue.setAttribute('open', '')
    } else if (!ouverte && dialogue.open) {
      if (typeof dialogue.close === 'function') dialogue.close()
      else dialogue.removeAttribute('open')
    }
  }, [ouverte])

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titre`}
      aria-describedby={description ? `${id}-description` : undefined}
      onCancel={(e) => {
        e.preventDefault()
        surFermeture()
      }}
      onClick={(e) => {
        // Un toucher sur le fond (le <dialog> lui-même, hors du panneau) ferme la feuille.
        if (e.target === e.currentTarget) surFermeture()
      }}
      className={cn(
        'm-0 max-h-none max-w-none bg-transparent p-0 text-foreground backdrop:animate-fondu open:flex',
        'fixed inset-x-0 top-auto bottom-0 w-full items-end justify-center',
        'sm:inset-0 sm:h-full sm:items-center sm:p-6',
      )}
    >
      {ouverte && (
        <div
          className={cn(
            'flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-card shadow-flottant animate-montee',
            'sm:max-h-[80dvh] sm:max-w-md sm:animate-ressort sm:rounded-[28px]',
            className,
          )}
        >
          <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border sm:hidden" />
          <div className="flex items-start gap-3 px-5 pt-3 pb-2 sm:px-6 sm:pt-6">
            <div className="min-w-0 flex-1 space-y-1">
              <h2 id={`${id}-titre`} className="text-xl font-bold tracking-tight">
                {titre}
              </h2>
              {description && (
                <p id={`${id}-description`} className="text-[15px] leading-relaxed text-muted-foreground">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={surFermeture}
              aria-label="Fermer"
              className="-mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground">
                <X className="size-4" weight="bold" aria-hidden />
              </span>
            </button>
          </div>
          {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-5 sm:px-6">{children}</div>}
          {pied && (
            <div className="pb-sur shrink-0 border-t border-border/70 bg-card px-5 pt-3 sm:px-6 sm:pb-6">
              <div className="flex flex-col gap-2 pb-3 sm:flex-row-reverse sm:pb-0">{pied}</div>
            </div>
          )}
          {!pied && <div className="pb-sur shrink-0" />}
        </div>
      )}
    </dialog>
  )
}
