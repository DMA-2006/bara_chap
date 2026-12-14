/**
 * Galerie de réalisations (12 au plus) : ajout d'une photo avec légende, suppression.
 * Les vignettes sont des images protégées, lues avec le jeton (`useImageProtegee`).
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ImageSquare, Plus, Trash, X } from '@phosphor-icons/react'
import { useEffect, useId, useMemo, useState } from 'react'

import { messageErreur } from '@/api/erreurs'
import { useImageProtegee } from '@/api/images'
import {
  ajouterRealisation,
  cheminRealisation,
  CLE_PROFIL_PRESTATAIRE,
  LEGENDE_MAX,
  type PhotoRealisation,
  REALISATIONS_MAX,
  supprimerRealisation,
} from '@/api/profil-prestataire'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { cn } from '@/lib/utils'

/** Une vignette carrée, légende en bas sur un dégradé. */
export function Vignette({
  prestataireId,
  photo,
  surSupprimer,
  suppressionEnCours,
  className,
}: {
  prestataireId: string
  photo: PhotoRealisation
  surSupprimer?: () => void
  suppressionEnCours?: boolean
  className?: string
}) {
  const url = useImageProtegee(cheminRealisation(prestataireId, photo.id))
  return (
    <figure className={cn('group relative aspect-square overflow-hidden rounded-2xl bg-muted', className)}>
      {url ? (
        <img src={url} alt={photo.legende ?? 'Réalisation'} className="size-full object-cover" />
      ) : (
        <span className="flex size-full animate-pulse items-center justify-center text-muted-foreground/50">
          <ImageSquare className="size-8" aria-hidden />
        </span>
      )}
      {photo.legende && (
        <figcaption className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent px-2.5 pt-6 pb-2 text-xs leading-snug font-medium text-white">
          <span className="line-clamp-2">{photo.legende}</span>
        </figcaption>
      )}
      {surSupprimer && (
        <button
          type="button"
          onClick={surSupprimer}
          disabled={suppressionEnCours}
          aria-label={`Supprimer la photo${photo.legende ? ` « ${photo.legende} »` : ''}`}
          className="absolute top-1.5 right-1.5 flex size-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
        >
          <Trash className="size-4" aria-hidden />
        </button>
      )}
    </figure>
  )
}

/** Le formulaire d'ajout : aperçu local de la photo choisie, légende, « Ajouter ». */
function AjoutPhoto({ surFini }: { surFini: () => void }) {
  const clientRequetes = useQueryClient()
  const idChamp = useId()
  const [fichier, setFichier] = useState<File | null>(null)
  const [legende, setLegende] = useState('')
  const apercu = useMemo(() => (fichier ? URL.createObjectURL(fichier) : null), [fichier])
  useEffect(
    () => () => {
      if (apercu) URL.revokeObjectURL(apercu)
    },
    [apercu],
  )
  const ajout = useMutation({
    mutationFn: () => ajouterRealisation(fichier as File, legende),
    onSuccess: async () => {
      await clientRequetes.invalidateQueries({ queryKey: CLE_PROFIL_PRESTATAIRE })
      setFichier(null)
      setLegende('')
      surFini()
    },
  })

  return (
    <div className="space-y-4 rounded-xl border border-dashed bg-muted/40 p-4">
      <div className="flex items-start gap-4">
        <label
          htmlFor={idChamp}
          className="relative flex size-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl bg-card text-foreground ring-1 ring-border has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
        >
          {apercu ? (
            <img src={apercu} alt="Photo choisie" className="size-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1 text-xs font-semibold">
              <ImageSquare className="size-7" weight="duotone" aria-hidden />
              Choisir
            </span>
          )}
          <input
            id={idChamp}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const choisi = e.target.files?.[0]
              e.target.value = ''
              if (choisi) setFichier(choisi)
            }}
          />
        </label>
        <div className="min-w-0 flex-1">
          <Champ
            libelle="Légende (facultatif)"
            placeholder="Ex. Salle de bain refaite à Cocody"
            maxLength={LEGENDE_MAX}
            value={legende}
            onChange={(e) => setLegende(e.target.value)}
            aide={`${legende.length}/${LEGENDE_MAX}`}
          />
        </div>
      </div>
      {ajout.isError && <Alerte>{messageErreur(ajout.error)}</Alerte>}
      <div className="flex flex-wrap justify-end gap-2">
        <Bouton variante="discret" onClick={surFini} disabled={ajout.isPending}>
          <X className="size-4" aria-hidden /> Annuler
        </Bouton>
        <Bouton onClick={() => ajout.mutate()} disabled={!fichier || ajout.isPending}>
          {ajout.isPending ? 'Envoi…' : 'Ajouter à ma galerie'}
        </Bouton>
      </div>
    </div>
  )
}

export function Galerie({ prestataireId, photos }: { prestataireId: string; photos: readonly PhotoRealisation[] }) {
  const clientRequetes = useQueryClient()
  const [ajoutOuvert, setAjoutOuvert] = useState(false)
  const suppression = useMutation({
    mutationFn: supprimerRealisation,
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: CLE_PROFIL_PRESTATAIRE }),
  })
  const plein = photos.length >= REALISATIONS_MAX

  function supprimer(photo: PhotoRealisation) {
    if (window.confirm('Supprimer cette photo de votre galerie ?')) suppression.mutate(photo.id)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground tabular-nums">
            {photos.length}/{REALISATIONS_MAX}
          </span>{' '}
          photos · montrez vos plus beaux travaux
        </p>
        {!ajoutOuvert && !plein && (
          <Bouton variante="doux" taille="petite" onClick={() => setAjoutOuvert(true)}>
            <Plus className="size-4" weight="bold" aria-hidden /> Ajouter
          </Bouton>
        )}
      </div>
      {ajoutOuvert && <AjoutPhoto surFini={() => setAjoutOuvert(false)} />}
      {suppression.isError && <Alerte>{messageErreur(suppression.error)}</Alerte>}
      {photos.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {photos.map((photo) => (
            <li key={photo.id}>
              <Vignette
                prestataireId={prestataireId}
                photo={photo}
                surSupprimer={() => supprimer(photo)}
                suppressionEnCours={suppression.isPending && suppression.variables === photo.id}
              />
            </li>
          ))}
        </ul>
      ) : (
        !ajoutOuvert && (
          <button
            type="button"
            onClick={() => setAjoutOuvert(true)}
            className="flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground transition-colors hover:border-foreground/20 hover:bg-muted/60"
          >
            <ImageSquare className="size-8 text-foreground" weight="duotone" aria-hidden />
            <span className="font-semibold text-foreground">Ajoutez votre première réalisation</span>
            Les clients choisissent plus volontiers un prestataire qui montre son travail.
          </button>
        )
      )}
      {plein && (
        <p className="text-sm text-muted-foreground">Galerie pleine : supprimez une photo pour en ajouter une autre.</p>
      )}
    </div>
  )
}
