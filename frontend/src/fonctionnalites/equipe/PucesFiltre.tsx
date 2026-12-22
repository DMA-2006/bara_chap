/**
 * Les filtres des listes de l'équipe, en puces (v5) : un bouton par
 * critère (« Service », « Commune »…) qui ouvre une liste à cocher, les choix actifs en puces
 * qu'on retire d'un clic, et le compteur de résultats.
 */
import { CaretDown, Check, MagnifyingGlass, X } from '@phosphor-icons/react'
import { useEffect, useId, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

const PUCE =
  'inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Au-delà, la liste propose un champ pour chercher un choix (communes, services). */
const SEUIL_RECHERCHE = 8

/** Sans accents ni majuscules, pour chercher « ebimpe » et trouver « Ébimpé ». */
const normaliser = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * Un critère de filtre : bouton + liste à cocher. Aucune case cochée = pas de filtre.
 * Tous les choix possibles sont proposés ; `comptes` affiche combien d'éléments portent chacun
 * (les choix sans élément restent cochables, en plus discret). Une longue liste a sa recherche.
 */
export function MenuFiltre<T extends string>({
  libelle,
  options,
  valeurs,
  surChangement,
  comptes,
}: {
  libelle: string
  options: Partial<Record<T, string>>
  valeurs: readonly T[]
  surChangement: (valeurs: T[]) => void
  comptes?: Partial<Record<T, number>>
}) {
  const [ouvert, setOuvert] = useState(false)
  const [cherche, setCherche] = useState('')
  const conteneur = useRef<HTMLDivElement>(null)
  const id = useId()
  const entrees = Object.entries(options) as [T, string][]

  useEffect(() => {
    if (!ouvert) return
    const fermerDehors = (e: PointerEvent) => {
      if (!conteneur.current?.contains(e.target as Node)) setOuvert(false)
    }
    const fermerEchap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOuvert(false)
    }
    document.addEventListener('pointerdown', fermerDehors)
    document.addEventListener('keydown', fermerEchap)
    return () => {
      document.removeEventListener('pointerdown', fermerDehors)
      document.removeEventListener('keydown', fermerEchap)
    }
  }, [ouvert])

  if (entrees.length === 0) return null
  const avecRecherche = entrees.length > SEUIL_RECHERCHE
  const filtre = normaliser(cherche.trim())
  const visibles = (filtre ? entrees.filter(([, texte]) => normaliser(texte).includes(filtre)) : entrees).toSorted(
    ([a], [b]) => (comptes ? (comptes[b] ?? 0) - (comptes[a] ?? 0) : 0),
  )
  const basculer = (valeur: T) =>
    surChangement(valeurs.includes(valeur) ? valeurs.filter((v) => v !== valeur) : [...valeurs, valeur])
  const actif = valeurs.length > 0

  return (
    <div ref={conteneur} className="relative">
      <button
        type="button"
        aria-expanded={ouvert}
        aria-controls={id}
        onClick={() => {
          setOuvert((o) => !o)
          setCherche('')
        }}
        className={cn(
          PUCE,
          actif
            ? 'bg-primary-doux text-primary-fonce ring-1 ring-primary/30'
            : 'bg-card text-foreground shadow-carte hover:bg-muted/60',
        )}
      >
        {libelle}
        {actif && (
          <span className="rounded-full bg-primary px-1.5 text-[11px] font-bold text-white tabular-nums">
            {valeurs.length}
          </span>
        )}
        <CaretDown className={cn('size-3.5 transition-transform', ouvert && 'rotate-180')} weight="bold" aria-hidden />
      </button>
      {ouvert && (
        <div
          id={id}
          role="group"
          aria-label={libelle}
          className="absolute top-full left-0 z-[1100] mt-2 flex max-h-96 w-72 animate-apparition flex-col overflow-hidden rounded-2xl bg-card shadow-flottant"
        >
          {avecRecherche && (
            <div className="relative border-b border-border/60 p-1.5">
              <MagnifyingGlass
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="search"
                value={cherche}
                onChange={(e) => setCherche(e.target.value)}
                placeholder={`Chercher (${entrees.length})`}
                aria-label={`Chercher dans ${libelle}`}
                className="h-10 w-full rounded-xl bg-muted/60 pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {visibles.length === 0 && <p className="px-2.5 py-3 text-sm text-muted-foreground">Aucun résultat.</p>}
            {visibles.map(([valeur, texte]) => {
              const nombre = comptes?.[valeur] ?? 0
              const choisi = valeurs.includes(valeur)
              return (
                <label
                  key={valeur}
                  className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors hover:bg-muted/70 has-focus-visible:bg-muted"
                >
                  <input type="checkbox" className="sr-only" checked={choisi} onChange={() => basculer(valeur)} />
                  <span
                    aria-hidden
                    className={cn(
                      'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] ring-1 transition-colors',
                      choisi ? 'bg-primary text-white ring-primary' : 'bg-card ring-border',
                    )}
                  >
                    {choisi && <Check className="size-3" weight="bold" />}
                  </span>
                  <span
                    className={cn(
                      'min-w-0 flex-1 truncate',
                      comptes && nombre === 0 && !choisi && 'text-muted-foreground',
                    )}
                  >
                    {texte}
                  </span>
                  {comptes && nombre > 0 && (
                    <span className="rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {nombre}
                    </span>
                  )}
                </label>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/** Les choix actifs, chacun retirable, et « Effacer les filtres ». */
export function FiltresActifs({
  puces,
  surEffacer,
}: {
  puces: { cle: string; libelle: string; retirer: () => void }[]
  surEffacer: () => void
}) {
  if (puces.length === 0) return null
  return (
    <ul className="flex flex-wrap items-center gap-1.5" aria-label="Filtres actifs">
      {puces.map((p) => (
        <li key={p.cle}>
          <button
            type="button"
            onClick={p.retirer}
            aria-label={`Retirer le filtre ${p.libelle}`}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-primary-doux pr-2 pl-3 text-xs font-semibold text-primary-fonce transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {p.libelle}
            <X className="size-3" weight="bold" aria-hidden />
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={surEffacer}
          className="inline-flex h-8 items-center rounded-full px-2.5 text-xs font-semibold text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Effacer les filtres
        </button>
      </li>
    </ul>
  )
}

/** « 12 demandes sur 40 ». */
export function CompteurResultats({
  nombre,
  total,
  singulier,
  pluriel,
  filtresActifs,
  complement,
}: {
  nombre: number
  total: number
  singulier: string
  pluriel: string
  filtresActifs: boolean
  complement?: string | undefined
}) {
  return (
    <p className="text-[13px] text-muted-foreground" aria-live="polite">
      <span className="font-semibold text-foreground tabular-nums">{nombre}</span> {nombre > 1 ? pluriel : singulier}
      {filtresActifs && nombre !== total && <> sur {total}</>}
      {complement && <> · {complement}</>}
    </p>
  )
}
