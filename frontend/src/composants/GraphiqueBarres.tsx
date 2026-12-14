/**
 * GraphiqueBarres — petit graphique à barres SVG (6 derniers mois, 8 dernières semaines…).
 *
 * Props :
 * - `donnees: { libelle: string; valeur: number }[]` : une barre par entrée, dans l'ordre ;
 * - `format?: (n: number) => string` : affichage des valeurs (par défaut : nombre fr-FR) ;
 * - `variante?: 'clair' | 'sombre'` : sur fond blanc (barres rouge doux, barre courante rouge du
 *   logo ; par défaut) ou sur une carte colorée (`CarteHero`, `Widget` `marque` : barres blanches) ;
 * - `titre?: string` : ce que mesure le graphique, en tête du résumé lu par les lecteurs d'écran ;
 * - `courant?: number` : l'indice de la barre accentuée (par défaut la dernière : la période en cours) ;
 * - `hauteur?: number` : hauteur du tracé en pixels (120 par défaut) ; `className`.
 *
 * Une seule série : pas de légende, une seule couleur et la barre courante accentuée, dont la
 * valeur est écrite au-dessus. Les autres valeurs s'affichent au survol, au toucher, ou au
 * clavier (flèches gauche / droite une fois le graphique sélectionné) ; un tableau masqué les
 * donne toutes aux lecteurs d'écran.
 */
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

type Donnee = { libelle: string; valeur: number }

const nombre = new Intl.NumberFormat('fr-FR')
const formatParDefaut = (n: number) => nombre.format(n)

/** Largeur maximale d'une barre, et l'espace pour la valeur au-dessus et les libellés dessous. */
const BARRE_MAX = 20
const MARGE_HAUT = 22
const MARGE_BAS = 24
const RAYON = 5

const COULEURS = {
  clair: {
    barre: 'fill-primary/[0.14]',
    survol: 'fill-primary/30',
    courante: 'fill-primary',
    texte: 'fill-muted-foreground',
    valeur: 'fill-foreground',
    base: 'stroke-border',
    bulle: 'bg-encre text-white',
  },
  sombre: {
    barre: 'fill-white/[0.28]',
    survol: 'fill-white/50',
    courante: 'fill-white',
    texte: 'fill-white/80',
    valeur: 'fill-white',
    base: 'stroke-white/20',
    bulle: 'bg-white text-foreground',
  },
} as const

/** Un rectangle aux coins du haut arrondis, posé sur la ligne de base (coins du bas carrés). */
function cheminBarre(x: number, y: number, largeur: number, hauteur: number): string {
  const r = Math.min(RAYON, largeur / 2, hauteur)
  const bas = y + hauteur
  return [
    `M${x},${bas}`,
    `V${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `H${x + largeur - r}`,
    `Q${x + largeur},${y} ${x + largeur},${y + r}`,
    `V${bas}`,
    'Z',
  ].join(' ')
}

/** Une phrase pour les lecteurs d'écran : l'étendue, la période en cours et le maximum. */
function resumer(donnees: readonly Donnee[], titre: string, format: (n: number) => string, courant: number): string {
  const premier = donnees[0]
  const dernier = donnees[donnees.length - 1]
  const actuel = donnees[courant]
  if (!premier || !dernier || !actuel) return `${titre} : aucune donnée.`
  const plusHaut = donnees.reduce((a, b) => (b.valeur > a.valeur ? b : a), premier)
  return (
    `${titre}, de ${premier.libelle} à ${dernier.libelle} ; ${actuel.libelle} : ${format(actuel.valeur)} ; ` +
    `le plus haut : ${format(plusHaut.valeur)} (${plusHaut.libelle}). Détail dans le tableau qui suit.`
  )
}

/** Suit la largeur du conteneur, pour un tracé net à toutes les tailles. */
function useLargeur<T extends HTMLElement>(initiale: number) {
  const ref = useRef<T>(null)
  const [largeur, setLargeur] = useState(initiale)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observateur = new ResizeObserver(([entree]) => {
      if (entree) setLargeur(Math.max(120, Math.round(entree.contentRect.width)))
    })
    observateur.observe(element)
    return () => observateur.disconnect()
  }, [])
  return [ref, largeur] as const
}

export function GraphiqueBarres({
  donnees,
  format = formatParDefaut,
  variante = 'clair',
  titre = 'Graphique',
  courant,
  hauteur = 120,
  className,
}: {
  donnees: readonly Donnee[]
  format?: (n: number) => string
  variante?: 'clair' | 'sombre'
  titre?: string
  courant?: number
  hauteur?: number
  className?: string
}) {
  const [ref, largeur] = useLargeur<HTMLDivElement>(320)
  const [survolee, setSurvolee] = useState<number | null>(null)
  const couleurs = COULEURS[variante]
  const indiceCourant = courant ?? donnees.length - 1

  const resume = resumer(donnees, titre, format, indiceCourant)
  const max = Math.max(0, ...donnees.map((d) => d.valeur))
  const traceHaut = MARGE_HAUT
  const traceHauteur = hauteur
  const base = traceHaut + traceHauteur
  const total = base + MARGE_BAS
  const pas = donnees.length > 0 ? largeur / donnees.length : largeur
  const largeurBarre = Math.max(6, Math.min(BARRE_MAX, pas * 0.42))

  const barres = donnees.map((d, i) => {
    const h = max > 0 ? (Math.max(0, d.valeur) / max) * traceHauteur : 0
    const centre = pas * i + pas / 2
    return { ...d, i, h, centre, x: centre - largeurBarre / 2, y: base - h }
  })
  const active = survolee === null ? null : (barres[survolee] ?? null)

  function surTouche(evenement: KeyboardEvent<HTMLDivElement>) {
    if (donnees.length === 0) return
    const depart = survolee ?? indiceCourant
    if (evenement.key === 'ArrowRight') setSurvolee(Math.min(donnees.length - 1, depart + 1))
    else if (evenement.key === 'ArrowLeft') setSurvolee(Math.max(0, depart - 1))
    else if (evenement.key === 'Escape') setSurvolee(null)
    else return
    evenement.preventDefault()
  }

  return (
    <div ref={ref} className={cn('relative w-full', className)}>
      <div
        role="img"
        aria-label={resume}
        tabIndex={0}
        onKeyDown={surTouche}
        onFocus={() => setSurvolee(indiceCourant)}
        onBlur={() => setSurvolee(null)}
        onPointerLeave={() => setSurvolee(null)}
        className={cn(
          'relative rounded-2xl select-none focus-visible:outline-none focus-visible:ring-2',
          variante === 'sombre' ? 'focus-visible:ring-white/60' : 'focus-visible:ring-ring',
        )}
      >
        <svg
          width={largeur}
          height={total}
          viewBox={`0 0 ${largeur} ${total}`}
          className="block max-w-full"
          aria-hidden
        >
          <line x1={0} x2={largeur} y1={base + 0.5} y2={base + 0.5} className={couleurs.base} strokeWidth={1} />
          {barres.map((b) => {
            const estCourante = b.i === indiceCourant
            return (
              <g key={`${b.libelle}-${b.i}`}>
                {b.h > 0 && (
                  <path
                    d={cheminBarre(b.x, b.y, largeurBarre, b.h)}
                    style={{ animationDelay: `${b.i * 45}ms` }}
                    className={cn(
                      'origin-bottom animate-[pousse_0.5s_cubic-bezier(0.22,1,0.36,1)_both] transition-[fill] duration-150 [transform-box:fill-box]',
                      estCourante ? couleurs.courante : survolee === b.i ? couleurs.survol : couleurs.barre,
                    )}
                  />
                )}
                {estCourante && (
                  <text
                    x={b.centre}
                    y={b.y - 7}
                    textAnchor="middle"
                    className={cn('text-[11px] font-semibold tabular-nums', couleurs.valeur)}
                  >
                    {format(b.valeur)}
                  </text>
                )}
                <text
                  x={b.centre}
                  y={base + 17}
                  textAnchor="middle"
                  className={cn(
                    'text-[11px]',
                    estCourante || survolee === b.i
                      ? cn('font-semibold', couleurs.valeur)
                      : cn('font-medium', couleurs.texte),
                  )}
                >
                  {b.libelle}
                </text>
                {/* La zone de survol couvre toute la colonne, pas seulement la barre. */}
                <rect
                  x={pas * b.i}
                  y={0}
                  width={pas}
                  height={total}
                  fill="transparent"
                  onPointerEnter={() => setSurvolee(b.i)}
                  onPointerDown={() => setSurvolee(b.i)}
                />
              </g>
            )
          })}
        </svg>
        {active && active.i !== indiceCourant && (
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg px-2.5 py-1.5 text-center shadow-flottant',
              couleurs.bulle,
            )}
            style={{
              left: Math.min(Math.max(active.centre, 48), largeur - 48),
              top: Math.max(active.y - 8, 34),
            }}
          >
            <span className="block text-sm font-semibold tabular-nums">{format(active.valeur)}</span>
            <span className="block text-[11px] opacity-70">{active.libelle}</span>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{titre}</caption>
        <tbody>
          {donnees.map((d, i) => (
            <tr key={`${d.libelle}-${i}`}>
              <th scope="row">{d.libelle}</th>
              <td>{format(d.valeur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
