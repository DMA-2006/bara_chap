/**
 * Les pièces communes aux étapes de l'inscription (v5) : la progression numérotée « 1/6 »,
 * la question avec sa tuile colorée, une ligne « pourquoi », les boutons, et les grandes
 * cartes à cocher.
 */
import { ArrowLeft, Check, type Icon, ShieldCheck } from '@phosphor-icons/react'
import { type FormEvent, type ReactNode, useEffect, useRef } from 'react'

import type { Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { cn } from '@/lib/utils'

export function Progression({ rang, total }: { rang: number; total: number }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className="flex h-7 shrink-0 items-center rounded-full bg-primary-doux px-3 text-[13px] font-bold text-primary-fonce tabular-nums"
      >
        {rang + 1}/{total}
      </span>
      <div
        role="progressbar"
        aria-label="Progression de l’inscription"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={rang + 1}
        aria-valuetext={`Étape ${rang + 1} sur ${total}`}
        className="flex flex-1 gap-1.5"
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors duration-300',
              i <= rang ? 'bg-primary' : 'bg-muted',
            )}
          />
        ))}
      </div>
    </div>
  )
}

/** Une ligne pour dire pourquoi on demande ces informations. */
export function Pourquoi({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2.5 rounded-2xl bg-succes/10 px-4 py-3 text-[13px] leading-snug text-succes-fonce">
      <ShieldCheck className="size-[18px] shrink-0" weight="fill" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

export function CadreEtape({
  titre,
  intro,
  icone,
  teinte = 'bleu',
  pourquoi,
  children,
  onSubmit,
  onRetour,
  libelleSuivant = 'Continuer',
  enCours = false,
  erreur,
  sansBouton = false,
  focaliser = true,
}: {
  titre: string
  intro?: ReactNode
  /** La tuile colorée au-dessus de la question. */
  icone?: Icon
  teinte?: Teinte
  pourquoi?: ReactNode
  children: ReactNode
  onSubmit?: (evenement: FormEvent<HTMLFormElement>) => void
  onRetour?: (() => void) | undefined
  libelleSuivant?: string
  enCours?: boolean
  erreur?: string | null | undefined
  /** Pour les étapes qui avancent seules (code secret). */
  sansBouton?: boolean
  /** Place le lecteur d'écran sur la question en arrivant sur l'étape. */
  focaliser?: boolean
}) {
  const question = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!focaliser) return
    question.current?.focus({ preventScroll: true })
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [focaliser])

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit?.(e)
      }}
      noValidate
      className="animate-apparition space-y-6"
    >
      <div className="flex items-center gap-3.5">
        {icone && <TuileIcone icone={icone} teinte={teinte} taille="md" className="animate-ressort" />}
        <div className="min-w-0 space-y-0.5">
          <h2
            ref={question}
            tabIndex={-1}
            className="text-[24px] leading-tight font-bold tracking-tight outline-none sm:text-[26px]"
          >
            {titre}
          </h2>
          {intro && <div className="text-[15px] leading-snug text-muted-foreground">{intro}</div>}
        </div>
      </div>
      {children}
      {pourquoi && <Pourquoi>{pourquoi}</Pourquoi>}
      {erreur && <Alerte>{erreur}</Alerte>}
      {sansBouton ? (
        onRetour && (
          <Bouton variante="discret" className="mx-auto flex" onClick={onRetour} aria-label="Étape précédente">
            <ArrowLeft className="size-4" aria-hidden /> Retour
          </Bouton>
        )
      ) : (
        <div className="flex items-center gap-3 pt-1">
          {onRetour && (
            <Bouton
              variante="contour"
              taille="icone"
              className="size-14 shrink-0"
              onClick={onRetour}
              aria-label="Étape précédente"
            >
              <ArrowLeft className="size-5" weight="bold" aria-hidden />
            </Bouton>
          )}
          <Bouton type="submit" taille="grande" className="flex-1" disabled={enCours}>
            {libelleSuivant}
          </Bouton>
        </div>
      )}
    </form>
  )
}

/** Une grande carte à cocher (case ou bouton radio), tuile colorée à gauche ou en haut. */
export function CarteChoix({
  type,
  choisi,
  onClick,
  icone,
  teinte,
  titre,
  detail,
  disposition = 'ligne',
}: {
  type: 'radio' | 'checkbox'
  choisi: boolean
  onClick: () => void
  icone: Icon
  teinte: Teinte
  titre: string
  detail: string
  disposition?: 'ligne' | 'colonne'
}) {
  return (
    <button
      type="button"
      role={type}
      aria-checked={choisi}
      onClick={onClick}
      className={cn(
        'relative flex w-full gap-3.5 rounded-2xl p-4 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98]',
        disposition === 'colonne' ? 'flex-col items-start pt-5' : 'items-center',
        choisi
          ? 'bg-primary-doux/60 ring-2 ring-primary'
          : 'bg-card ring-1 ring-border hover:bg-muted/40 hover:ring-foreground/20',
      )}
    >
      <TuileIcone icone={icone} teinte={teinte} taille="md" />
      <span className={cn('min-w-0 flex-1 space-y-0.5', disposition === 'ligne' && 'pr-6')}>
        <span className="block text-[16px] font-bold tracking-tight">{titre}</span>
        <span className="block text-[13px] leading-snug text-muted-foreground">{detail}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          'absolute top-4 right-4 flex size-6 items-center justify-center transition-all',
          type === 'radio' ? 'rounded-full' : 'rounded-lg',
          choisi ? 'animate-ressort bg-primary text-white' : 'ring-2 ring-border ring-inset',
        )}
      >
        {choisi && <Check className="size-3.5" weight="bold" />}
      </span>
    </button>
  )
}
