/**
 * Pagination (v6) — une liste longue, parcourue sans effort.
 *
 * - Téléphone (`mode="progressif"`) : la suite arrive toute seule en approchant du bas
 *   (défilement infini), avec un bouton « Voir plus » et une barre d'avancement « 20 sur 87 ».
 * - Ordinateur (`mode="numeros"`) : « 21–40 sur 87 » à gauche, ‹ 1 … 4 5 6 … 12 › à droite.
 *
 * `ZonePaginee` enveloppe la liste : en changeant de page, elle remonte en douceur en haut de la
 * liste et fait apparaître la nouvelle page en fondu (rien si `prefers-reduced-motion`).
 * La logique (découpe, numéros, page dans l'adresse) est dans `paginer.ts`.
 *
 *   const { tranche, mode } = usePagination(resultats, filtres.page)
 *   <ZonePaginee tranche={tranche} mode={mode} surPage={(page) => changer({ page })}>
 *     <ListeCarte>{tranche.elements.map(...)}</ListeCarte>
 *   </ZonePaginee>
 */
import { ArrowDown, CaretLeft, CaretRight } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

import { libellePlage, type ModePagination, numerosVisibles, type Tranche } from './paginer'

type Proprietes = {
  tranche: Tranche<unknown>
  mode: ModePagination
  /** Reçoit la page voulue (1 pour la première). */
  surPage: (page: number) => void
  /** Le nom de ce qu'on compte, au pluriel (« demandes ») : lu par les lecteurs d'écran. */
  nom?: string
  /** Une suite est en route depuis le serveur : on montre des squelettes. */
  chargement?: boolean
  className?: string
}

const mouvementReduit = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

function BoutonPage({
  actif = false,
  desactive = false,
  surClic,
  libelle,
  children,
}: {
  actif?: boolean
  desactive?: boolean
  surClic: () => void
  libelle: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={surClic}
      disabled={desactive}
      aria-label={libelle}
      aria-current={actif ? 'page' : undefined}
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 disabled:pointer-events-none disabled:opacity-35',
        actif
          ? 'bg-primary text-primary-foreground shadow-[0_6px_14px_-8px_rgb(226_27_35/0.8)]'
          : 'text-foreground/75 hover:bg-muted hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function Numeros({ tranche, surPage, nom, className }: Proprietes) {
  const { page, pages } = tranche
  if (tranche.total === 0) return null
  return (
    <nav
      aria-label={`Pages${nom ? ` des ${nom}` : ''}`}
      className={cn('flex flex-wrap items-center justify-between gap-3 px-1', className)}
    >
      <p className="text-sm text-muted-foreground" aria-live="polite">
        <span className="font-semibold text-foreground tabular-nums">{libellePlage(tranche)}</span>
        {nom && ` ${nom}`}
      </p>
      {pages > 1 && (
        <div className="flex items-center gap-0.5 rounded-full bg-card p-1 shadow-carte">
          <BoutonPage libelle="Page précédente" desactive={page <= 1} surClic={() => surPage(page - 1)}>
            <CaretLeft className="size-4" weight="bold" aria-hidden />
          </BoutonPage>
          {numerosVisibles(page, pages).map((n, i) =>
            n === 'ellipse' ? (
              <span key={`e${i}`} aria-hidden className="w-6 text-center text-sm text-muted-foreground">
                …
              </span>
            ) : (
              <BoutonPage key={n} actif={n === page} libelle={`Page ${n}`} surClic={() => surPage(n)}>
                {n}
              </BoutonPage>
            ),
          )}
          <BoutonPage libelle="Page suivante" desactive={page >= pages} surClic={() => surPage(page + 1)}>
            <CaretRight className="size-4" weight="bold" aria-hidden />
          </BoutonPage>
        </div>
      )}
    </nav>
  )
}

/** Deux lignes fantômes, le temps que la suite arrive. */
function Squelettes() {
  return (
    <div aria-hidden className="space-y-3">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="flex h-[72px] items-center gap-4 rounded-2xl bg-card px-4 shadow-carte motion-safe:animate-pulse"
          style={{ animationDelay: `${i * 120}ms` }}
        >
          <div className="size-10 rounded-[12px] bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-2/5 rounded-full bg-muted" />
            <div className="h-3 w-3/4 rounded-full bg-muted" />
          </div>
        </div>
      ))}
    </div>
  )
}

function Progressif({ tranche, surPage, nom, chargement = false, className }: Proprietes) {
  const sentinelle = useRef<HTMLDivElement>(null)
  const { page, suite, fin, total } = tranche
  // Le dernier appel reçu, pour ne pas réabonner l'observateur à chaque rendu.
  const suivante = useRef(() => surPage(page + 1))
  useEffect(() => {
    suivante.current = () => surPage(page + 1)
  })

  useEffect(() => {
    const cible = sentinelle.current
    if (!cible || !suite || chargement || typeof IntersectionObserver === 'undefined') return
    const observateur = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting)) suivante.current()
      },
      { rootMargin: '0px 0px 480px 0px' },
    )
    observateur.observe(cible)
    return () => observateur.disconnect()
  }, [page, suite, chargement])

  if (total === 0) return null
  const avancement = Math.round((fin / total) * 100)
  return (
    <div className={cn('space-y-3', className)}>
      {chargement && <Squelettes />}
      {suite ? (
        <div ref={sentinelle} className="flex flex-col items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => surPage(page + 1)}
            disabled={chargement}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-card px-5 text-sm font-semibold shadow-carte transition-all duration-150 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] disabled:opacity-60"
          >
            <ArrowDown className="size-4 text-primary" weight="bold" aria-hidden />
            Voir plus
          </button>
          <div className="flex items-center gap-2.5 text-xs text-muted-foreground" aria-live="polite">
            <span aria-hidden className="h-1 w-16 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${avancement}%` }}
              />
            </span>
            <span className="tabular-nums">
              {fin} sur {total}
              {nom && ` ${nom}`}
            </span>
          </div>
        </div>
      ) : (
        page > 1 && (
          <p className="flex items-center justify-center gap-2 pt-1 text-xs text-muted-foreground">
            <span aria-hidden className="h-px w-8 bg-border" />
            {total} {nom ?? 'au total'}, tout est affiché
            <span aria-hidden className="h-px w-8 bg-border" />
          </p>
        )
      )}
    </div>
  )
}

export function Pagination(props: Proprietes) {
  return props.mode === 'numeros' ? <Numeros {...props} /> : <Progressif {...props} />
}

/**
 * La liste et sa pagination. En mode `numeros`, changer de page remonte en haut de la liste
 * (si elle est sortie de l'écran) et fait apparaître la nouvelle page en fondu.
 */
export function ZonePaginee({ children, className, ...props }: Proprietes & { children: ReactNode }) {
  const haut = useRef<HTMLDivElement>(null)
  const { mode, surPage, tranche } = props
  const changer = (page: number) => {
    surPage(page)
    const zone = haut.current
    if (mode !== 'numeros' || !zone) return
    if (zone.getBoundingClientRect().top < 0) {
      zone.scrollIntoView({ behavior: mouvementReduit() ? 'auto' : 'smooth', block: 'start' })
    }
  }
  return (
    <div ref={haut} className={cn('scroll-mt-24 space-y-4', className)}>
      <div key={mode === 'numeros' ? tranche.page : 'progressif'} className="motion-safe:animate-apparition">
        {children}
      </div>
      <Pagination {...props} surPage={changer} />
    </div>
  )
}
