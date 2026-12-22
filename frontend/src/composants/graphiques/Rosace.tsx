/**
 * Rosace — une série courte (les 6 derniers mois) en pétales autour d'un cercle : l'AIRE de
 * chaque pétale est proportionnelle à sa valeur, la période en cours est pleine, les autres
 * plus claires. Le centre affiche la valeur choisie (la période en cours par défaut) ; survol,
 * toucher ou flèches du clavier en montrent une autre. Les pétales s'ouvrent à l'apparition.
 *
 * Props :
 * - `donnees: { libelle, valeur }[]` : dans l'ordre (le premier en haut, puis sens horaire) ;
 * - `format?: (n: number) => string` : affichage au centre (compact de préférence) ;
 * - `titre: string` : ce que mesure la rosace, en tête du résumé lu par les lecteurs d'écran ;
 * - `variante?: 'clair' | 'sombre'` : sur carte blanche (rouge) ou sur le dégradé (blanc) ;
 * - `courant?: number` : l'indice mis en avant (par défaut le dernier) ;
 * - `className` : la largeur ; la hauteur suit.
 */
import { type KeyboardEvent, useState } from 'react'

import { cn } from '@/lib/utils'

import { COURBE, DUREE_TRACE, useVisible } from './animation'
import { cheminSecteur, polaire, rayonRosace } from './geometrie'
import { TableauMasque } from './TableauMasque'

type Donnee = { libelle: string; valeur: number }

const COTE = 240
const C = COTE / 2
const INTERIEUR = 44
const EXTERIEUR = 92
const ESPACE = 4

const nombre = new Intl.NumberFormat('fr-FR')
const formatParDefaut = (n: number) => nombre.format(n)

const COULEURS = {
  clair: { plein: 'fill-primary', pale: 'fill-primary/25', fond: 'fill-primary/[0.06]', grille: 'stroke-border' },
  sombre: { plein: 'fill-white', pale: 'fill-white/40', fond: 'fill-white/[0.1]', grille: 'stroke-white/20' },
} as const

export function Rosace({
  donnees,
  format = formatParDefaut,
  titre,
  variante = 'clair',
  courant,
  className,
}: {
  donnees: readonly Donnee[]
  format?: (n: number) => string
  titre: string
  variante?: 'clair' | 'sombre'
  courant?: number
  className?: string
}) {
  const [ref, visible] = useVisible<HTMLDivElement>()
  const [choisi, setChoisi] = useState<number | null>(null)
  const n = donnees.length
  const indiceCourant = courant ?? n - 1
  const actif = choisi ?? indiceCourant
  const max = Math.max(0, ...donnees.map((d) => d.valeur))
  const pas = 360 / Math.max(1, n)
  const couleurs = COULEURS[variante]
  const sombre = variante === 'sombre'
  const enAvant = donnees[actif]
  const resume =
    n === 0
      ? `${titre} : aucune donnée.`
      : `${titre} : ${donnees.map((d) => `${d.libelle} ${format(d.valeur)}`).join(', ')}.`

  function surTouche(evenement: KeyboardEvent<HTMLDivElement>) {
    if (n === 0) return
    if (evenement.key === 'ArrowRight' || evenement.key === 'ArrowDown') setChoisi((actif + 1) % n)
    else if (evenement.key === 'ArrowLeft' || evenement.key === 'ArrowUp') setChoisi((actif - 1 + n) % n)
    else if (evenement.key === 'Escape') setChoisi(null)
    else return
    evenement.preventDefault()
  }

  return (
    <div ref={ref} className={cn('w-full', className)}>
      <div
        role="img"
        aria-label={resume}
        tabIndex={0}
        onKeyDown={surTouche}
        onBlur={() => setChoisi(null)}
        onPointerLeave={() => setChoisi(null)}
        className={cn(
          'relative mx-auto aspect-square w-full rounded-full select-none focus-visible:outline-none focus-visible:ring-2',
          sombre ? 'focus-visible:ring-white/60' : 'focus-visible:ring-ring',
        )}
      >
        <svg viewBox={`0 0 ${COTE} ${COTE}`} className="size-full" aria-hidden>
          {[0.25, 0.5, 1].map((f) => (
            <circle
              key={f}
              cx={C}
              cy={C}
              r={rayonRosace(f, 1, INTERIEUR, EXTERIEUR)}
              fill="none"
              className={couleurs.grille}
              strokeDasharray={f === 1 ? undefined : '2 4'}
            />
          ))}
          {donnees.map((d, i) => {
            const debut = i * pas - pas / 2 + ESPACE / 2
            const fin = (i + 1) * pas - pas / 2 - ESPACE / 2
            const r = rayonRosace(d.valeur, max, INTERIEUR, EXTERIEUR)
            const plein = i === actif
            return (
              <g key={`${d.libelle}-${i}`} onPointerEnter={() => setChoisi(i)} onPointerDown={() => setChoisi(i)}>
                <path d={cheminSecteur(C, C, INTERIEUR, EXTERIEUR, debut, fin)} className={couleurs.fond} />
                {r > INTERIEUR && (
                  <path
                    d={cheminSecteur(C, C, INTERIEUR, r, debut, fin)}
                    className={cn('transition-[fill] duration-150', plein ? couleurs.plein : couleurs.pale)}
                    style={{
                      transform: visible ? 'scale(1)' : 'scale(0.4)',
                      opacity: visible ? 1 : 0,
                      transformOrigin: `${C}px ${C}px`,
                      transition: `transform ${DUREE_TRACE}ms ${COURBE} ${i * 70}ms, opacity 300ms ease ${i * 70}ms, fill 150ms`,
                    }}
                  />
                )}
              </g>
            )
          })}
        </svg>
        {donnees.map((d, i) => {
          const p = polaire(C, C, EXTERIEUR + 15, i * pas)
          return (
            <span
              key={`${d.libelle}-${i}`}
              aria-hidden
              className={cn(
                'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[11px]',
                i === actif
                  ? cn('font-bold', sombre ? 'text-white' : 'text-foreground')
                  : cn('font-medium', sombre ? 'text-white/75' : 'text-muted-foreground'),
              )}
              style={{ left: `${(p.x / COTE) * 100}%`, top: `${(p.y / COTE) * 100}%` }}
            >
              {d.libelle}
            </span>
          )
        })}
        {enAvant && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
          >
            <span className="text-[11px] leading-none font-extrabold tracking-tight whitespace-nowrap tabular-nums sm:text-[13px]">
              {format(enAvant.valeur)}
            </span>
          </div>
        )}
      </div>
      <TableauMasque titre={titre} lignes={donnees.map((d) => [d.libelle, format(d.valeur)])} />
    </div>
  )
}
