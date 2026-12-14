/**
 * Les opérateurs de paiement mobile, avec leurs vrais logos (`src/assets/operateurs/`, tirés des
 * icônes de leurs applications officielles ; marques de leurs propriétaires).
 *
 *   <LogoOperateur moyen="wave" />                  // une tuile ; billets, banque ou chèque sinon
 *   <RangeeOperateurs titre="Compatible avec" />    // les quatre, logo et nom
 *   <PileOperateurs />                              // les quatre, serrés (décoratif)
 */
import { Bank, Money, Note } from '@phosphor-icons/react'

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
