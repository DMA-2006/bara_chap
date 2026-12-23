/**
 * Briques des écrans d'argent (v6), communes au prestataire, au client et à l'équipe.
 *
 * - `Montant` : « 25 000 F CFA », le nombre en gras et l'unité plus petite ; `signe` (+ ou −).
 * - `LigneArgent` : une ligne d'historique (logo de l'opérateur ou tuile, titre, détail, montant
 *   coloré, date courte).
 * - `GroupeMois` : un mois, son total et ses lignes, dans une carte.
 * - `BarreReglement` : payé / dû, en barre (vert quand tout est réglé).
 */
import type { ReactNode } from 'react'

import { ListeCarte } from '@/composants/ui/carte'
import { cn } from '@/lib/utils'

import { formaterJourCourt, formaterNombre } from './periodes'

export type TonMontant = 'normal' | 'entrant' | 'sortant' | 'barre'

const TONS: Readonly<Record<TonMontant, string>> = {
  // Hérite de la couleur du texte autour (blanc sur fond sombre, par exemple).
  normal: '',
  entrant: 'text-succes-fonce',
  sortant: 'text-erreur-fonce',
  barre: 'text-muted-foreground line-through',
}

export function Montant({
  valeur,
  signe,
  ton = 'normal',
  unite = 'F CFA',
  className,
}: {
  valeur: number
  signe?: '+' | '−'
  ton?: TonMontant
  unite?: string
  className?: string
}) {
  // Le texte lu (et cherché) reste « 25 000 F CFA » d'un seul tenant ; l'affichage sépare l'unité.
  return (
    <span className={cn('font-bold tracking-tight whitespace-nowrap tabular-nums', TONS[ton], className)}>
      <span aria-hidden>
        {signe}
        {formaterNombre(valeur)}
        <span className="ml-[0.25em] text-[0.68em] font-semibold opacity-70">{unite}</span>
      </span>
      <span className="sr-only">
        {signe === '−' ? 'moins ' : signe}
        {formaterNombre(valeur)} {unite}
      </span>
    </span>
  )
}

export function LigneArgent({
  visuel,
  titre,
  detail,
  montant,
  signe,
  ton = 'normal',
  date,
  enDessous,
  className,
}: {
  visuel: ReactNode
  titre: ReactNode
  detail?: ReactNode
  montant: number
  signe?: '+' | '−'
  ton?: TonMontant
  /** ISO 8601 : affichée en « 12 déc. » sous le montant. */
  date?: string | undefined
  /** Une ligne pleine largeur sous la ligne (barre de règlement, action). */
  enDessous?: ReactNode
  className?: string
}) {
  return (
    <li className={cn('px-4 py-3.5 sm:px-5', className)}>
      <div className="flex items-center gap-3.5">
        <span className="flex w-10 shrink-0 justify-center">{visuel}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{titre}</p>
          {detail && <p className="truncate text-[13px] text-muted-foreground">{detail}</p>}
        </div>
        <div className="shrink-0 text-right">
          <Montant valeur={montant} {...(signe ? { signe } : {})} ton={ton} className="block text-[15px]" />
          {date && (
            <time dateTime={date} className="block text-xs text-muted-foreground">
              {formaterJourCourt(date)}
            </time>
          )}
        </div>
      </div>
      {enDessous && <div className="mt-3 pl-[54px]">{enDessous}</div>}
    </li>
  )
}

export function GroupeMois({
  titre,
  total,
  signeTotal,
  children,
}: {
  titre: string
  total?: number
  signeTotal?: '+' | '−'
  children: ReactNode
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-end justify-between gap-3 px-4">
        <h3 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">{titre}</h3>
        {total !== undefined && (
          <Montant
            valeur={Math.abs(total)}
            {...(signeTotal ? { signe: signeTotal } : {})}
            className="text-[13px] text-muted-foreground"
          />
        )}
      </div>
      <ListeCarte>{children}</ListeCarte>
    </section>
  )
}

export function BarreReglement({ paye, du, className }: { paye: number; du: number; className?: string }) {
  const part = du > 0 ? Math.min(100, Math.round((paye / du) * 100)) : 100
  const regle = part >= 100
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span
        role="progressbar"
        aria-label="Réglé"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={part}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <span
          className={cn(
            'block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none',
            regle ? 'bg-succes' : 'bg-attention',
          )}
          style={{ width: `${Math.max(part, 3)}%` }}
        />
      </span>
      <span className="text-xs font-semibold text-muted-foreground tabular-nums">{part} %</span>
    </div>
  )
}
