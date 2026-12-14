/**
 * BarreRecherche — un champ de recherche façon iOS (v5) : pilule blanche à ombre douce, loupe à
 * gauche, bouton « Effacer » à droite, halo rouge léger au focus.
 *
 * Props :
 * - `value: string` et `onChange: (valeur: string) => void` : champ contrôlé ;
 * - `placeholder?: string` (« Rechercher… » par défaut) ;
 * - `libelle?: string` : nom accessible (par défaut, le placeholder) ;
 * - `delai?: number` : en millisecondes ; si présent, `onChange` n'est appelé qu'après une
 *   pause de frappe (ex. 250 pour une recherche réseau). L'effacement, lui, est immédiat ;
 * - `autoFocus?: boolean`, `className`.
 */
import { MagnifyingGlass, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

export function BarreRecherche({
  value,
  onChange,
  placeholder = 'Rechercher…',
  libelle,
  delai,
  autoFocus,
  className,
}: {
  value: string
  onChange: (valeur: string) => void
  placeholder?: string
  libelle?: string
  delai?: number
  autoFocus?: boolean
  className?: string
}) {
  const [saisie, setSaisie] = useState(value)
  const [suivie, setSuivie] = useState(value)
  const minuterie = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const champ = useRef<HTMLInputElement>(null)

  // La valeur change de l'extérieur (filtres effacés, adresse) : on la reprend.
  if (value !== suivie) {
    setSuivie(value)
    setSaisie(value)
  }

  useEffect(() => () => clearTimeout(minuterie.current), [])

  function changer(texte: string) {
    setSaisie(texte)
    clearTimeout(minuterie.current)
    if (delai && texte !== '') minuterie.current = setTimeout(() => onChange(texte), delai)
    else onChange(texte)
  }

  return (
    <div className={cn('relative', className)}>
      <MagnifyingGlass
        className="pointer-events-none absolute top-1/2 left-4 size-[19px] -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        ref={champ}
        type="search"
        value={saisie}
        onChange={(e) => changer(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && saisie) {
            e.preventDefault()
            changer('')
          }
        }}
        placeholder={placeholder}
        aria-label={libelle ?? placeholder}
        autoFocus={autoFocus}
        enterKeyHint="search"
        className="h-12 w-full appearance-none rounded-full bg-card pr-12 pl-12 text-base text-foreground shadow-carte transition-shadow duration-150 placeholder:text-muted-foreground hover:shadow-[0_0_0_1px_rgb(60_30_20/0.12),0_6px_20px_-10px_rgb(60_30_20/0.14)] focus-visible:shadow-[0_0_0_2px_var(--primary),0_0_0_6px_rgb(226_27_35/0.12)] focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {saisie && (
        <button
          type="button"
          onClick={() => {
            changer('')
            champ.current?.focus()
          }}
          aria-label="Effacer la recherche"
          className="absolute top-1/2 right-0.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-muted">
            <X className="size-3.5" weight="bold" aria-hidden />
          </span>
        </button>
      )}
    </div>
  )
}
