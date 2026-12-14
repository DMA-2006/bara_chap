/**
 * Où en est la demande : une frise de quatre étapes colorées (Exposée → Devis → Intervention →
 * Terminé), l'étape en cours qui « respire », et une phrase qui dit quoi faire.
 */
import { Check, ClipboardText, Hammer, Prohibit, Receipt, SealCheck } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'

import { STATUTS, type Statut } from '@/api/demandes'
import { fondTeinte, TEINTES } from '@/composants/teintes'
import { cn } from '@/lib/utils'

import { etapesSuivi } from './etapes-suivi'

const ICONES: readonly Icon[] = [ClipboardText, Receipt, Hammer, SealCheck]

const ETATS_LUS = { faite: 'terminée', actuelle: 'en cours', a_venir: 'à venir' } as const

export function SuiviDemande({ statut }: { statut: Statut }) {
  const etapes = etapesSuivi(statut)
  const { explication, ton } = STATUTS[statut]

  if (!etapes) {
    return (
      <section className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-carte">
        <span className="flex size-11 items-center justify-center rounded-[13px] bg-muted text-muted-foreground">
          <Prohibit className="size-6" weight="fill" aria-hidden />
        </span>
        <p className="font-bold">Demande annulée</p>
      </section>
    )
  }

  const actuelle = etapes.find((e) => e.etat === 'actuelle')
  return (
    <section className="space-y-4 rounded-2xl bg-card p-4 shadow-carte sm:p-5">
      <ol aria-label="Avancement de la demande" className="grid grid-cols-4">
        {etapes.map(({ libelle, teinte, etat }, i) => {
          const Pictogramme = ICONES[i] ?? Check
          const allumee = etat !== 'a_venir'
          return (
            <li
              key={libelle}
              aria-current={etat === 'actuelle' ? 'step' : undefined}
              className="relative flex flex-col items-center gap-2 text-center"
            >
              {i > 0 && (
                <span
                  aria-hidden
                  className="absolute top-6 right-[calc(50%+26px)] left-[calc(-50%+26px)] h-1 -translate-y-1/2 rounded-full bg-muted"
                >
                  {allumee && (
                    <span
                      className="absolute inset-0 rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${TEINTES[etapes[i - 1]!.teinte].teinte}, ${TEINTES[teinte].teinte})`,
                      }}
                    />
                  )}
                </span>
              )}
              <span
                aria-hidden
                style={allumee ? fondTeinte(teinte) : undefined}
                className={cn(
                  'relative flex size-12 items-center justify-center rounded-[15px] transition-transform',
                  allumee ? 'text-white shadow-carte' : 'bg-muted text-muted-foreground/70',
                  etat === 'actuelle' && 'scale-110',
                )}
              >
                {etat === 'actuelle' && (
                  <span
                    className="absolute inset-0 animate-ping rounded-[15px] opacity-30 motion-reduce:hidden"
                    style={fondTeinte(teinte)}
                  />
                )}
                {etat === 'faite' ? (
                  <Check className="relative size-6" weight="bold" />
                ) : (
                  <Pictogramme className="relative size-6" weight="fill" />
                )}
              </span>
              <span
                className={cn(
                  'text-[12px] leading-tight sm:text-[13px]',
                  allumee ? 'font-bold' : 'text-muted-foreground',
                )}
                style={etat === 'actuelle' ? { color: TEINTES[teinte].texte } : undefined}
              >
                {libelle}
                <span className="sr-only"> : {ETATS_LUS[etat]}</span>
              </span>
            </li>
          )
        })}
      </ol>
      <p
        className={cn(
          'rounded-xl px-4 py-3 text-[15px] leading-snug font-medium',
          ton === 'action'
            ? 'bg-attention/18 text-attention-fonce'
            : actuelle
              ? TEINTES[actuelle.teinte].doux
              : 'bg-muted',
        )}
      >
        {explication}
      </p>
    </section>
  )
}
