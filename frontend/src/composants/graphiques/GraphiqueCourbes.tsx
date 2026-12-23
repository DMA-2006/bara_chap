/**
 * GraphiqueCourbes — une ou deux séries en courbes lisses, avec un dégradé doux dessous.
 * Comme les bougies : une phrase en haut décrit le point choisi (le dernier d'abord) ; toucher,
 * survol ou flèches en choisissent un autre ; rien n'est écrit sur les courbes.
 *
 * Props : `libelles` (un par point), `series` ({ nom, couleur, valeurs }), `phrase(i)`,
 * `format` (axe), `titre`, `className`.
 */
import { type KeyboardEvent, type PointerEvent, useId, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

import { COURBE, DUREE_TRACE, useVisible } from './animation'
import { aireLisse, cheminLisse, colonneSous, graduations, versY } from './echelles'
import { TableauMasque } from './TableauMasque'

export type Serie = { nom: string; couleur: string; valeurs: readonly number[] }

const L = 640
const H = 220
const MARGE = { haut: 12, bas: 26, gauche: 52, droite: 8 }

export function GraphiqueCourbes({
  libelles,
  series,
  phrase,
  format,
  titre,
  className,
}: {
  libelles: readonly string[]
  series: readonly Serie[]
  phrase: (indice: number) => string
  format: (n: number) => string
  titre: string
  className?: string
}) {
  const [ref, visible] = useVisible<SVGSVGElement>()
  const svg = useRef<SVGSVGElement | null>(null)
  const id = useId()
  const n = libelles.length
  const [choisi, setChoisi] = useState<number | null>(null)
  const actuel = choisi ?? n - 1
  const { haut: max, valeurs: reperes } = graduations(Math.max(0, ...series.flatMap((s) => s.valeurs)))
  const largeur = L - MARGE.gauche - MARGE.droite
  const bas = H - MARGE.bas
  const x = (i: number) => (n <= 1 ? MARGE.gauche + largeur / 2 : MARGE.gauche + (i / (n - 1)) * largeur)
  const y = (v: number) => versY(v, max, MARGE.haut, bas)
  const pasEtiquettes = Math.max(1, Math.ceil(n / 6))

  const choisirSous = (e: PointerEvent<SVGSVGElement>) => {
    const cadre = svg.current?.getBoundingClientRect()
    if (!cadre || cadre.width === 0) return
    const position = ((e.clientX - cadre.left) / cadre.width) * L
    // Le point le plus proche : chaque point possède la bande qui l'entoure.
    const pas = n > 1 ? largeur / (n - 1) : largeur
    setChoisi(colonneSous(position + pas / 2, MARGE.gauche, pas * n, n))
  }
  const clavier = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft') setChoisi(Math.max(0, actuel - 1))
    else if (e.key === 'ArrowRight') setChoisi(Math.min(n - 1, actuel + 1))
    else return
    e.preventDefault()
  }

  if (n === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Pas encore de données.</p>

  return (
    <div className={cn('space-y-3', className)}>
      <p aria-live="polite" className="min-h-10 rounded-2xl bg-muted/60 px-3.5 py-2.5 text-[13.5px] leading-snug">
        {phrase(actuel)}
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
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.nom} id={`${id}-${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={s.couleur} stopOpacity={0.28} />
              <stop offset="100%" stopColor={s.couleur} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {reperes.map((v) => (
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
        <line
          x1={x(actuel)}
          x2={x(actuel)}
          y1={MARGE.haut}
          y2={bas}
          className="stroke-foreground/25 transition-all duration-150"
          strokeWidth={1.5}
        />
        {series.map((s, i) => {
          const points = s.valeurs.map((v, j) => ({ x: x(j), y: y(v) }))
          return (
            <g key={s.nom}>
              <path
                d={aireLisse(points, bas)}
                fill={`url(#${id}-${i})`}
                style={{ opacity: visible ? 1 : 0, transition: `opacity ${DUREE_TRACE}ms ${COURBE} 300ms` }}
              />
              <path
                d={cheminLisse(points)}
                fill="none"
                stroke={s.couleur}
                strokeWidth={2.5}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={visible ? 0 : 1}
                style={{ transition: `stroke-dashoffset ${DUREE_TRACE * 1.3}ms ${COURBE} ${i * 150}ms` }}
              />
              <circle
                cx={x(actuel)}
                cy={y(s.valeurs[actuel] ?? 0)}
                r={5}
                fill="var(--color-card, #fff)"
                stroke={s.couleur}
                strokeWidth={2.5}
                className="transition-all duration-150"
              />
            </g>
          )
        })}
        {libelles.map((libelle, i) =>
          i % pasEtiquettes === 0 || i === n - 1 ? (
            <text
              key={`${libelle}-${i}`}
              x={x(i)}
              y={H - 7}
              textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
              className={cn('text-[11px]', i === actuel ? 'fill-foreground font-semibold' : 'fill-muted-foreground')}
            >
              {libelle}
            </text>
          ) : null,
        )}
      </svg>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
        {series.map((s) => (
          <li key={s.nom} className="flex items-center gap-1.5">
            <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: s.couleur }} /> {s.nom}
          </li>
        ))}
      </ul>
      <TableauMasque titre={titre} lignes={libelles.map((libelle, i) => [libelle, phrase(i)])} />
    </div>
  )
}
