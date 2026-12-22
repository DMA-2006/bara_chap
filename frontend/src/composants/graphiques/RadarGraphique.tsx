/**
 * RadarGraphique — une toile d'araignée à 3–8 axes : chaque axe va de 0 (centre) à 1 (bord).
 * La forme colorée grandit depuis le centre à l'apparition ; les libellés sont du HTML, nets
 * à toutes les tailles.
 *
 * Props :
 * - `axes: { libelle, part, valeur }[]` : `part` entre 0 et 1 (bornée), `valeur` est le texte
 *   affiché sous le libellé (« 2/12 ») ;
 * - `couleur: string` : la couleur de la forme (hexadécimal) ;
 * - `titre: string` : ce que mesure le radar, en tête du résumé lu par les lecteurs d'écran ;
 * - `className` : la largeur ; la hauteur suit.
 */
import { cn } from '@/lib/utils'

import { COURBE, DUREE_TRACE, useVisible } from './animation'
import { borner, pointsRadar, polaire, polygone } from './geometrie'
import { TableauMasque } from './TableauMasque'

export type AxeRadar = { libelle: string; part: number; valeur: string }

const LARGEUR = 320
const HAUTEUR = 270
const CX = LARGEUR / 2
const CY = HAUTEUR / 2
const RAYON = 86
const NIVEAUX = [0.25, 0.5, 0.75, 1]

/** Où poser le libellé d'un axe : centré en haut et en bas, collé au côté ailleurs. */
function ancrage(angle: number): string {
  const a = ((angle % 360) + 360) % 360
  const vertical = a < 20 || a > 340 ? '-translate-y-full' : a > 160 && a < 200 ? '' : '-translate-y-1/2'
  const horizontal =
    a < 20 || a > 340 || (a > 160 && a < 200)
      ? '-translate-x-1/2 text-center'
      : a < 180
        ? 'text-left'
        : '-translate-x-full text-right'
  return cn(vertical, horizontal)
}

export function RadarGraphique({
  axes,
  couleur,
  titre,
  className,
}: {
  axes: readonly AxeRadar[]
  couleur: string
  titre: string
  className?: string
}) {
  const [ref, visible] = useVisible<HTMLDivElement>()
  const n = axes.length
  const angle = (i: number) => (360 * i) / Math.max(1, n)
  const parts = axes.map((a) => borner(a.part))
  const sommets = pointsRadar(parts, CX, CY, RAYON)
  const resume = `${titre} : ${axes.map((a) => `${a.libelle} ${a.valeur}`).join(', ')}.`

  return (
    <div ref={ref} className={cn('w-full', className)}>
      <div role="img" aria-label={resume} className="relative mx-auto aspect-[320/270] w-full max-w-[380px]">
        <svg viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} className="size-full" aria-hidden>
          {NIVEAUX.map((niveau) => (
            <polygon
              key={niveau}
              points={polygone(pointsRadar(Array(n).fill(niveau), CX, CY, RAYON))}
              fill={niveau === 1 ? 'var(--color-muted)' : 'none'}
              fillOpacity={niveau === 1 ? 0.5 : undefined}
              className="stroke-border"
              strokeWidth={1}
            />
          ))}
          {axes.map((a, i) => {
            const bout = polaire(CX, CY, RAYON, angle(i))
            return <line key={a.libelle} x1={CX} y1={CY} x2={bout.x} y2={bout.y} className="stroke-border" />
          })}
          <g
            style={{
              transform: visible ? 'scale(1)' : 'scale(0)',
              transformOrigin: `${CX}px ${CY}px`,
              transition: `transform ${DUREE_TRACE}ms ${COURBE}`,
            }}
          >
            <polygon
              points={polygone(sommets)}
              fill={couleur}
              fillOpacity={0.2}
              stroke={couleur}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
            {sommets.map((p, i) => (
              <circle
                key={axes[i]?.libelle ?? i}
                cx={p.x}
                cy={p.y}
                r={4}
                fill="white"
                stroke={couleur}
                strokeWidth={2.5}
              />
            ))}
          </g>
        </svg>
        {axes.map((a, i) => {
          const p = polaire(CX, CY, RAYON + 12, angle(i))
          return (
            <span
              key={a.libelle}
              aria-hidden
              className={cn('absolute leading-tight whitespace-nowrap', ancrage(angle(i)))}
              style={{ left: `${(p.x / LARGEUR) * 100}%`, top: `${(p.y / HAUTEUR) * 100}%` }}
            >
              <span className="block text-[11px] font-semibold text-muted-foreground">{a.libelle}</span>
              <span className="block text-[13px] font-extrabold tabular-nums">{a.valeur}</span>
            </span>
          )
        })}
      </div>
      <TableauMasque titre={titre} lignes={axes.map((a) => [a.libelle, a.valeur])} />
    </div>
  )
}
