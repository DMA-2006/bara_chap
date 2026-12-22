/**
 * GraphiqueBougies — une bougie par période (semaine), façon trading, mais lisible par tous :
 * - le corps va du premier au dernier jour : vert si la semaine finit plus haut qu'elle n'a
 *   commencé, orange sinon ; les mèches montrent le meilleur et le plus faible jour ;
 * - une courbe lisse par-dessus : la moyenne par jour, sur la même échelle ;
 * - en haut, une phrase simple sur la bougie choisie (la dernière d'abord) : toucher, survol ou
 *   flèches du clavier en choisissent une autre. Aucun texte ne passe sur le graphique.
 *
 * Props : `bougies` (dans l'ordre), `format` (montants des axes, compact), `titre` (résumé lu
 * par les lecteurs d'écran), `className`.
 */
import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react'

import { TEINTES } from '@/composants/teintes'
import { cn } from '@/lib/utils'

import { COURBE, DUREE_TRACE, useVisible } from './animation'
import { cheminLisse, colonneSous, graduations, versY } from './echelles'
import { TableauMasque } from './TableauMasque'

export type DonneeBougie = {
  libelle: string
  ouverture: number
  cloture: number
  haut: number
  bas: number
  moyenne: number
  /** La phrase affichée quand la bougie est choisie. */
  phrase: string
}

const L = 640
const H = 240
const MARGE = { haut: 12, bas: 28, gauche: 52, droite: 8 }
const HAUSSE = TEINTES.vert.teinte
const BAISSE = TEINTES.orange.teinte

export function GraphiqueBougies({
  bougies,
  format,
  titre,
  className,
}: {
  bougies: readonly DonneeBougie[]
  format: (n: number) => string
  titre: string
  className?: string
}) {
  const [ref, visible] = useVisible<SVGSVGElement>()
  const svg = useRef<SVGSVGElement | null>(null)
  const [choisie, setChoisie] = useState<number | null>(null)
  const actuelle = choisie ?? bougies.length - 1
  const n = bougies.length
  const { haut: max, valeurs } = graduations(Math.max(0, ...bougies.map((b) => b.haut)))
  const largeur = L - MARGE.gauche - MARGE.droite
  const colonne = n > 0 ? largeur / n : largeur
  const corps = Math.max(4, Math.min(28, colonne * 0.56))
  const y = (v: number) => versY(v, max, MARGE.haut, H - MARGE.bas)
  const centre = (i: number) => MARGE.gauche + colonne * (i + 0.5)
  const moyenne = cheminLisse(bougies.map((b, i) => ({ x: centre(i), y: y(b.moyenne) })))
  const pasEtiquettes = Math.max(1, Math.ceil(n / 7))
  const selection = bougies[actuelle]

  const choisirSous = (e: PointerEvent<SVGSVGElement>) => {
    const cadre = svg.current?.getBoundingClientRect()
    if (!cadre || cadre.width === 0) return
    const x = ((e.clientX - cadre.left) / cadre.width) * L
    setChoisie(colonneSous(x, MARGE.gauche, largeur, n))
  }
  const clavier = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft') setChoisie(Math.max(0, actuelle - 1))
    else if (e.key === 'ArrowRight') setChoisie(Math.min(n - 1, actuelle + 1))
    else return
    e.preventDefault()
  }

  if (n === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Pas encore de données.</p>

  return (
    <div className={cn('space-y-3', className)}>
      <p aria-live="polite" className="min-h-10 rounded-2xl bg-muted/60 px-3.5 py-2.5 text-[13.5px] leading-snug">
        {selection?.phrase}
      </p>
      <svg
        ref={(element) => {
          svg.current = element
          ref.current = element
        }}
        viewBox={`0 0 ${L} ${H}`}
        role="img"
        aria-label={`${titre}. Flèches gauche et droite pour parcourir.`}
        tabIndex={0}
        onPointerMove={choisirSous}
        onPointerDown={choisirSous}
        onKeyDown={clavier}
        className="w-full touch-pan-y rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {valeurs.map((v) => (
          <g key={v}>
            <line
              x1={MARGE.gauche}
              x2={L - MARGE.droite}
              y1={y(v)}
              y2={y(v)}
              className="stroke-border"
              strokeDasharray={v === 0 ? undefined : '3 5'}
            />
            <text x={MARGE.gauche - 8} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {format(v)}
            </text>
          </g>
        ))}
        {actuelle >= 0 && (
          <rect
            x={MARGE.gauche + colonne * actuelle + 1}
            y={MARGE.haut}
            width={Math.max(0, colonne - 2)}
            height={H - MARGE.haut - MARGE.bas}
            rx={8}
            className="fill-muted/70 transition-[x] duration-200"
          />
        )}
        {bougies.map((b, i) => {
          const couleur = b.cloture >= b.ouverture ? HAUSSE : BAISSE
          const haut = y(Math.max(b.ouverture, b.cloture))
          const hauteur = Math.max(2, Math.abs(y(b.ouverture) - y(b.cloture)))
          return (
            <g
              key={b.libelle}
              style={{
                transformOrigin: `${centre(i)}px ${H - MARGE.bas}px`,
                transform: visible ? 'scaleY(1)' : 'scaleY(0)',
                transition: `transform ${DUREE_TRACE}ms ${COURBE} ${i * 35}ms`,
                opacity: i === actuelle || choisie === null ? 1 : 0.55,
              }}
            >
              <line x1={centre(i)} x2={centre(i)} y1={y(b.haut)} y2={y(b.bas)} stroke={couleur} strokeWidth={2} />
              <rect x={centre(i) - corps / 2} y={haut} width={corps} height={hauteur} rx={3} fill={couleur} />
            </g>
          )
        })}
        <path
          d={moyenne}
          fill="none"
          className="stroke-foreground"
          strokeWidth={2.25}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={visible ? 0 : 1}
          style={{ transition: `stroke-dashoffset ${DUREE_TRACE * 1.4}ms ${COURBE} 200ms` }}
        />
        {selection && (
          <circle
            cx={centre(actuelle)}
            cy={y(selection.moyenne)}
            r={4.5}
            className="fill-card stroke-foreground"
            strokeWidth={2}
          />
        )}
        {bougies.map((b, i) =>
          i % pasEtiquettes === 0 || i === n - 1 ? (
            <text
              key={`x-${b.libelle}`}
              x={centre(i)}
              y={H - 8}
              textAnchor="middle"
              className={cn('text-[11px]', i === actuelle ? 'fill-foreground font-semibold' : 'fill-muted-foreground')}
            >
              {b.libelle}
            </text>
          ) : null,
        )}
      </svg>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-2 rounded-sm" style={{ background: HAUSSE }} /> Semaine en hausse
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-2 rounded-sm" style={{ background: BAISSE }} /> En baisse
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-4 rounded-full bg-foreground" /> Moyenne par jour
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-0.5 bg-muted-foreground" /> Meilleur et plus faible jour
        </li>
      </ul>
      <TableauMasque titre={titre} lignes={bougies.map((b) => [b.libelle, b.phrase])} />
    </div>
  )
}
