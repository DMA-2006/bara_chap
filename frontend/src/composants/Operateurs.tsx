/**
 * Les opérateurs de paiement mobile, avec leurs vrais logos (`src/assets/operateurs/`, tirés des
 * icônes de leurs applications officielles ; marques de leurs propriétaires).
 *
 *   <LogoOperateur moyen="wave" />                  // une tuile ; billets, banque ou chèque sinon
 *   <RangeeOperateurs titre="Compatible avec" />    // les quatre, logo et nom
 *   <PileOperateurs />                              // les quatre, serrés (décoratif)
 */
import { Bank, Check, Money, Note } from '@phosphor-icons/react'
import { useId } from 'react'

import { MOYENS_PAIEMENT } from '@/api/paiements'
import type { Schema } from '@/api/types'
import moov from '@/assets/operateurs/moov-money.webp'
import mtn from '@/assets/operateurs/mtn-momo.webp'
import orange from '@/assets/operateurs/orange-money.webp'
import wave from '@/assets/operateurs/wave.webp'
import { cn } from '@/lib/utils'

import { TuileIcone } from './TuileIcone'

type Moyen = Schema<'Moyen'>

const LOGOS = { wave, orange_money: orange, mtn_money: mtn, moov_money: moov } as const
const MOBILES = Object.keys(LOGOS) as (keyof typeof LOGOS)[]
const AUTRES = {
  especes: { icone: Money, teinte: 'vert' },
  virement: { icone: Bank, teinte: 'bleu' },
  cheque: { icone: Note, teinte: 'violet' },
} as const

/** Le logo d'un moyen de paiement, en tuile arrondie. Décoratif : son nom est écrit à côté. */
export function LogoOperateur({ moyen, className }: { moyen: Moyen; className?: string }) {
  if (!(moyen in LOGOS)) {
    const { icone, teinte } = AUTRES[moyen as keyof typeof AUTRES]
    return <TuileIcone icone={icone} teinte={teinte} {...(className ? { className } : {})} />
  }
  return (
    <img
      src={LOGOS[moyen as keyof typeof LOGOS]}
      alt=""
      className={cn('size-10 shrink-0 rounded-[24%] bg-white object-cover ring-1 ring-black/8', className)}
    />
  )
}

export function RangeeOperateurs({ titre, className }: { titre?: string; className?: string }) {
  return (
    <div className={cn('space-y-3', className)}>
      {titre && <p className="text-[13px] font-semibold text-muted-foreground">{titre}</p>}
      <ul aria-label="Opérateurs acceptés" className="echelon grid grid-cols-4 gap-2">
        {MOBILES.map((m) => (
          <li key={m} className="flex min-w-0 flex-col items-center gap-2 text-center">
            <LogoOperateur moyen={m} className="size-14 shadow-carte sm:size-16" />
            <span className="text-xs leading-tight font-semibold">{MOYENS_PAIEMENT[m]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PileOperateurs({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('flex -space-x-2', className)}>
      {MOBILES.map((m) => (
        <LogoOperateur key={m} moyen={m} className="size-8 ring-2 ring-card" />
      ))}
    </span>
  )
}

export type MoyenMobile = Schema<'MoyenMobile'>

/**
 * Choisir l'application où l'on reçoit son argent : quatre tuiles, un toucher. La tuile choisie
 * s'allume (anneau, fond doux, coche). De vrais boutons radio (masqués) gardent le clavier et les
 * lecteurs d'écran. `suggestion` (d'après le préfixe du numéro) s'affiche tant que rien n'est choisi.
 */
export function ChoixOperateur({
  valeur,
  surChoix,
  suggestion = null,
  titre = 'Où recevoir vos gains ?',
  erreur,
}: {
  valeur: MoyenMobile | null
  surChoix: (moyen: MoyenMobile) => void
  suggestion?: MoyenMobile | null
  titre?: string
  erreur?: string | undefined
}) {
  const nom = useId()
  return (
    <fieldset className="space-y-3">
      <legend className="text-[15px] font-bold">{titre}</legend>
      <div className="grid grid-cols-2 gap-2.5 min-[420px]:grid-cols-4">
        {MOBILES.map((m) => {
          const choisi = valeur === m
          return (
            <label
              key={m}
              className={cn(
                'group relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 px-2 pt-3.5 pb-3 text-center transition-all duration-200',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2',
                choisi
                  ? 'border-primary bg-primary-doux shadow-[0_10px_24px_-14px_rgb(226_27_35/0.7)]'
                  : 'border-transparent bg-card shadow-carte hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]',
              )}
            >
              <input
                type="radio"
                name={nom}
                value={m}
                checked={choisi}
                onChange={() => surChoix(m)}
                className="sr-only"
              />
              <LogoOperateur
                moyen={m}
                className={cn(
                  'size-12 transition-transform duration-200 sm:size-14',
                  choisi ? 'scale-105' : 'group-hover:scale-105',
                )}
              />
              <span className="text-[13px] leading-tight font-semibold">{MOYENS_PAIEMENT[m]}</span>
              <span
                aria-hidden
                className={cn(
                  'absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-primary text-white transition-all duration-200',
                  choisi ? 'scale-100 opacity-100' : 'scale-50 opacity-0',
                )}
              >
                <Check className="size-3" weight="bold" />
              </span>
              {!valeur && suggestion === m && (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-foreground px-2 py-0.5 text-[10px] font-bold text-background">
                  Suggéré
                </span>
              )}
            </label>
          )
        })}
      </div>
      {erreur && <p className="text-[13px] font-medium text-destructive">{erreur}</p>}
    </fieldset>
  )
}
