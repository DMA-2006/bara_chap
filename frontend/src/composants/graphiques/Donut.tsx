/**
 * Donut — une répartition : chaque part se dessine à son tour autour de l'anneau, avec une
 * légende (nombre et pourcentage, dont la somme fait 100). Le total s'écrit au centre.
 *
 * Props :
 * - `parts: { libelle, valeur, couleur, lien? }[]` : dans l'ordre d'affichage (le plus grand
 *   d'abord, de préférence) ; `lien` rend la ligne de légende cliquable ;
 * - `titre: string` : ce que répartit le donut, en tête du résumé lu par les lecteurs d'écran ;
 * - `centre?: ReactNode` : au milieu (le total, par défaut) ;
 * - `format?: (n: number) => string` : affichage des valeurs ;
 * - `maxLegende?: number` : au-delà, les plus petites parts sont regroupées en « Autres » ;
 * - `className`.
 */
import { CaretRight } from '@phosphor-icons/react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { COURBE, DUREE_TRACE, useVisible } from './animation'
import { pourcentages, segmentsDonut } from './geometrie'
import { TableauMasque } from './TableauMasque'

export type PartDonut = { libelle: string; valeur: number; couleur: string; lien?: LinkProps }

const nombre = new Intl.NumberFormat('fr-FR')
const formatParDefaut = (n: number) => nombre.format(n)
const GRIS_AUTRES = '#8E8E93'

/** Garde les `max - 1` plus grandes parts et regroupe le reste en « Autres ». */
function regrouper(parts: readonly PartDonut[], max: number): PartDonut[] {
  if (parts.length <= max) return [...parts]
  const triees = [...parts].sort((a, b) => b.valeur - a.valeur)
  const gardees = triees.slice(0, max - 1)
  const reste = triees.slice(max - 1).reduce((s, p) => s + p.valeur, 0)
  return [...gardees, { libelle: 'Autres', valeur: reste, couleur: GRIS_AUTRES }]
}

export function Donut({
  parts: brutes,
  titre,
  centre,
  format = formatParDefaut,
  maxLegende = 6,
  className,
}: {
  parts: readonly PartDonut[]
  titre: string
  centre?: ReactNode
  format?: (n: number) => string
  maxLegende?: number
  className?: string
}) {
  const [ref, visible] = useVisible<HTMLDivElement>()
  const parts = regrouper(brutes, maxLegende)
  const segments = segmentsDonut(
    parts.map((p) => p.valeur),
    1.4,
  )
  const pct = pourcentages(parts.map((p) => p.valeur))
  const total = parts.reduce((s, p) => s + Math.max(0, p.valeur), 0)
  const resume = `${titre} : ${parts.map((p, i) => `${p.libelle} ${format(p.valeur)} (${pct[i]} %)`).join(', ')}.`

  return (
    <div ref={ref} className={cn('flex flex-wrap items-center justify-center gap-x-5 gap-y-4', className)}>
      <div role="img" aria-label={resume} className="relative aspect-square w-[120px] shrink-0 sm:w-[140px]">
        <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden>
          <circle cx={100} cy={100} r={78} fill="none" className="stroke-muted" strokeWidth={26} />
          {parts.map((p, i) => {
            const s = segments[i]
            if (!s || s.longueur <= 0) return null
            return (
              <circle
                key={p.libelle}
                cx={100}
                cy={100}
                r={78}
                fill="none"
                stroke={p.couleur}
                strokeWidth={26}
                pathLength={100}
                strokeDasharray={visible ? `${s.longueur} ${100 - s.longueur}` : `0 100`}
                strokeDashoffset={-s.debut}
                style={{ transition: `stroke-dasharray ${DUREE_TRACE * 0.7}ms ${COURBE} ${i * 110}ms` }}
              />
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {centre ?? (
            <>
              <span className="text-[22px] leading-none font-extrabold tracking-tight tabular-nums">
                {format(total)}
              </span>
              <span className="mt-1 text-[11px] font-semibold text-muted-foreground">au total</span>
            </>
          )}
        </div>
      </div>

      <ul className="min-w-[210px] flex-1 space-y-0.5">
        {parts.map((p, i) => {
          const contenu = (
            <>
              <span aria-hidden className="size-3 shrink-0 rounded-[4px]" style={{ backgroundColor: p.couleur }} />
              <span className="min-w-0 flex-1 text-[13px] leading-tight font-semibold">{p.libelle}</span>
              <span className="text-[13px] font-extrabold tabular-nums">{format(p.valeur)}</span>
              <span className="w-10 text-right text-xs font-medium text-muted-foreground tabular-nums">{pct[i]} %</span>
              {p.lien && (
                <CaretRight className="size-3.5 shrink-0 text-muted-foreground/50" weight="bold" aria-hidden />
              )}
            </>
          )
          const classes = 'flex min-h-10 items-center gap-2.5 rounded-xl px-2'
          return (
            <li key={p.libelle}>
              {p.lien ? (
                <Link
                  {...p.lien}
                  className={cn(
                    classes,
                    'transition-colors duration-150 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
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
      <TableauMasque titre={titre} lignes={parts.map((p, i) => [p.libelle, `${format(p.valeur)} (${pct[i]} %)`])} />
    </div>
  )
}
