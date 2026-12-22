/**
 * Anneaux — des anneaux concentriques façon « anneaux d'activité » : chaque anneau se remplit
 * de 0 à sa part (tracé qui se dessine à l'apparition, en cascade), à côté d'une légende.
 *
 * Props :
 * - `anneaux: { libelle, part, couleur, valeur, lien? }[]` : de l'extérieur vers l'intérieur.
 *   `part` entre 0 et 1 (bornée), `valeur` est ce qu'affiche la légende (« 8 », « 8 000 F »),
 *   `lien` rend la ligne de légende cliquable ;
 * - `titre: string` : ce que montrent les anneaux, en tête du résumé lu par les lecteurs d'écran ;
 * - `centre?: ReactNode` : au milieu (un total) ;
 * - `note?: string` : une précision sous la légende (« Comparé à votre meilleur mois ») ;
 * - `className`.
 */
import { CaretRight } from '@phosphor-icons/react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { transitionTrace, useVisible } from './animation'
import { borner, decalage } from './geometrie'
import { TableauMasque } from './TableauMasque'

export type Anneau = { libelle: string; part: number; couleur: string; valeur: string; lien?: LinkProps }

const COTE = 200

/** L'épaisseur et le rayon de chaque anneau : plus il y en a, plus ils sont fins. */
function dimensions(nombre: number) {
  const epaisseur = Math.min(16, 60 / (nombre * 1.2))
  const ecart = epaisseur * 0.2
  return { epaisseur, rayon: (i: number) => COTE / 2 - 2 - epaisseur / 2 - i * (epaisseur + ecart) }
}

const pourcent = (part: number) => `${Math.round(borner(part) * 100)} %`

export function Anneaux({
  anneaux,
  titre,
  centre,
  note,
  className,
}: {
  anneaux: readonly Anneau[]
  titre: string
  centre?: ReactNode
  note?: string
  className?: string
}) {
  const [ref, visible] = useVisible<HTMLDivElement>()
  const { epaisseur, rayon } = dimensions(anneaux.length)
  const resume = `${titre} : ${anneaux.map((a) => `${a.libelle} ${a.valeur} (${pourcent(a.part)})`).join(', ')}.`

  return (
    <div ref={ref} className={cn('flex flex-wrap items-center justify-center gap-x-5 gap-y-4', className)}>
      <div role="img" aria-label={resume} className="relative aspect-square w-[132px] shrink-0 sm:w-[144px]">
        <svg viewBox={`0 0 ${COTE} ${COTE}`} className="size-full -rotate-90" aria-hidden>
          {anneaux.map((a, i) => {
            const part = borner(a.part)
            return (
              <g key={a.libelle}>
                <circle
                  cx={COTE / 2}
                  cy={COTE / 2}
                  r={rayon(i)}
                  fill="none"
                  stroke={a.couleur}
                  strokeOpacity={0.16}
                  strokeWidth={epaisseur}
                />
                {part > 0 && (
                  <circle
                    cx={COTE / 2}
                    cy={COTE / 2}
                    r={rayon(i)}
                    fill="none"
                    stroke={a.couleur}
                    strokeWidth={epaisseur}
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray="100 100"
                    strokeDashoffset={visible ? decalage(part) : 100}
                    opacity={visible ? 1 : 0}
                    style={transitionTrace(i * 140, 'stroke-dashoffset, opacity')}
                  />
                )}
              </g>
            )
          })}
        </svg>
        {centre && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{centre}</div>
        )}
      </div>

      <div className="min-w-[170px] flex-1">
        <ul className="space-y-1">
          {anneaux.map((a) => {
            const contenu = (
              <>
                <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: a.couleur }} />
                <span className="min-w-0 flex-1 text-[13px] leading-tight font-semibold text-muted-foreground">
                  {a.libelle}
                </span>
                <span className="text-[17px] font-extrabold tracking-tight tabular-nums">{a.valeur}</span>
                {a.lien && (
                  <CaretRight
                    className="size-3.5 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5"
                    weight="bold"
                    aria-hidden
                  />
                )}
              </>
            )
            const classes = 'flex min-h-11 items-center gap-2.5 rounded-xl px-2'
            return (
              <li key={a.libelle}>
                {a.lien ? (
                  <Link
                    {...a.lien}
                    className={cn(
                      classes,
                      'group transition-colors duration-150 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]',
                    )}
                  >
                    {contenu}
                  </Link>
                ) : (
                  <div className={classes}>{contenu}</div>
                )}
              </li>
            )
          })}
        </ul>
        {note && <p className="mt-1 px-2 text-xs text-muted-foreground">{note}</p>}
      </div>
      <TableauMasque titre={titre} lignes={anneaux.map((a) => [a.libelle, `${a.valeur} (${pourcent(a.part)})`])} />
    </div>
  )
}
