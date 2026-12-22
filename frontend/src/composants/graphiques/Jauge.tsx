/**
 * Jauge — un arc qui se remplit jusqu'à sa part : demi-cercle (`forme="demi"`) ou cercle ouvert
 * en bas (`forme="cercle"`, 270°, comme un compteur). Un repère facultatif marque l'objectif.
 *
 * Props :
 * - `part: number | null` : entre 0 et 1 (bornée) ; `null` = pas de donnée (arc vide) ;
 * - `couleur: string` : la couleur de l'arc (hexadécimal) ;
 * - `repere?: number` : la position de l'objectif, entre 0 et 1 ;
 * - `forme?: 'demi' | 'cercle'` (`'cercle'` par défaut) ;
 * - `resume: string` : la phrase lue par les lecteurs d'écran (« Taux de réponse : 100 % ») ;
 * - `children` : ce qui s'affiche au centre (la valeur) ;
 * - `epaisseur?: number` (en unités du dessin, sur 200 de large) ; `retard?: number` (ms) ;
 * - `className` : la taille (`w-28`…), le graphique garde ses proportions.
 */
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { transitionTrace, useVisible } from './animation'
import { borner, cheminArc, decalage, polaire } from './geometrie'

const FORMES = {
  demi: { debut: -90, fin: 90, hauteur: 112, cy: 100 },
  cercle: { debut: -135, fin: 135, hauteur: 200, cy: 100 },
} as const

export function Jauge({
  part,
  couleur,
  repere,
  forme = 'cercle',
  resume,
  children,
  epaisseur = 18,
  retard = 0,
  className,
}: {
  part: number | null
  couleur: string
  repere?: number | undefined
  forme?: 'demi' | 'cercle'
  resume: string
  children?: ReactNode
  epaisseur?: number
  retard?: number
  className?: string
}) {
  const [ref, visible] = useVisible<HTMLDivElement>()
  const { debut, fin, hauteur, cy } = FORMES[forme]
  const rayon = 100 - epaisseur / 2 - 4
  const arc = cheminArc(100, cy, rayon, debut, fin)
  const rempli = part === null ? 0 : borner(part)
  const angleRepere = repere === undefined ? null : debut + borner(repere) * (fin - debut)
  const repereA = angleRepere === null ? null : polaire(100, cy, rayon - epaisseur / 2 - 3, angleRepere)
  const repereB = angleRepere === null ? null : polaire(100, cy, rayon + epaisseur / 2 + 3, angleRepere)

  return (
    <div
      ref={ref}
      role="img"
      aria-label={resume}
      className={cn('relative', forme === 'demi' ? 'aspect-[200/112]' : 'aspect-square', className)}
    >
      <svg viewBox={`0 0 200 ${hauteur}`} className="size-full overflow-visible" aria-hidden>
        <path d={arc} fill="none" stroke={couleur} strokeOpacity={0.14} strokeWidth={epaisseur} strokeLinecap="round" />
        {rempli > 0 && (
          <path
            d={arc}
            fill="none"
            stroke={couleur}
            strokeWidth={epaisseur}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={visible ? decalage(rempli) : 100}
            opacity={visible ? 1 : 0}
            style={transitionTrace(retard, 'stroke-dashoffset, opacity')}
          />
        )}
        {repereA && repereB && (
          <line
            x1={repereA.x}
            y1={repereA.y}
            x2={repereB.x}
            y2={repereB.y}
            className="stroke-foreground/70"
            strokeWidth={3}
            strokeLinecap="round"
          />
        )}
      </svg>
      {children && (
        <div
          className={cn(
            'absolute inset-x-0 flex flex-col items-center text-center',
            forme === 'demi' ? 'bottom-0' : 'inset-y-0 justify-center',
          )}
        >
          {children}
        </div>
      )}
    </div>
  )
}
