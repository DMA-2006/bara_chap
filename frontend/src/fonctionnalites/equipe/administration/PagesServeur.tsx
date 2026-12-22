/**
 * « Précédente / Suivante » pour une liste paginée par le back, qui ne donne pas de total :
 * la page suivante existe quand le back a renvoyé une ligne de plus que demandé.
 *
 * Props : `page` (à partir de 1), `suite`, `nombre` (lignes de la page affichée), `taille`
 * (lignes par page), `toujours` (montrer la barre même sur une seule page), `surPage`.
 * Changer de page remonte en haut de l'écran : la liste repart de sa première ligne.
 */
import { CaretDoubleLeft, CaretLeft, CaretRight } from '@phosphor-icons/react'

import { TAILLE_PAGE } from '@/api/administration'
import { Bouton } from '@/composants/ui/bouton'

import { plageAffichee } from './plage-affichee'

export function PagesServeur({
  page,
  suite,
  nombre,
  taille = TAILLE_PAGE,
  toujours = false,
  chargement = false,
  surPage,
}: {
  page: number
  suite: boolean
  nombre?: number
  taille?: number
  toujours?: boolean
  chargement?: boolean
  surPage: (page: number) => void
}) {
  if (page === 1 && !suite && !toujours) return null
  const aller = (cible: number) => {
    surPage(cible)
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-2">
      <div className="flex gap-2">
        {page > 2 && (
          <Bouton
            variante="contour"
            taille="petite"
            disabled={chargement}
            onClick={() => aller(1)}
            aria-label="Première page"
          >
            <CaretDoubleLeft className="size-4" weight="bold" aria-hidden />
            <span className="hidden sm:inline">Début</span>
          </Bouton>
        )}
        <Bouton variante="contour" taille="petite" disabled={page <= 1 || chargement} onClick={() => aller(page - 1)}>
          <CaretLeft className="size-4" weight="bold" aria-hidden />{' '}
          <span className="hidden sm:inline">Précédente</span>
        </Bouton>
      </div>
      <span className="text-center text-sm text-muted-foreground tabular-nums" aria-live="polite">
        Page {page}
        {nombre !== undefined && (
          <span className="block text-xs sm:ml-1 sm:inline">· {plageAffichee(page, nombre, taille)}</span>
        )}
      </span>
      <Bouton variante="contour" taille="petite" disabled={!suite || chargement} onClick={() => aller(page + 1)}>
        <span className="hidden sm:inline">Suivante</span> <CaretRight className="size-4" weight="bold" aria-hidden />
      </Bouton>
    </nav>
  )
}
