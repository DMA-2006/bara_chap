/**
 * Les réalisations d'un prestataire : vignettes, puis une visionneuse plein écran
 * (flèches du clavier, Échap pour fermer, boutons précédent / suivant).
 */
import { CaretLeft, CaretRight, ImageSquare, X } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'

import { cheminRealisation, type PhotoRealisation } from '@/api/annuaire'
import { useImageProtegee } from '@/api/images'
import { cn } from '@/lib/utils'

function Image({
  prestataireId,
  photo,
  className,
}: {
  prestataireId: string
  photo: PhotoRealisation
  className?: string
}) {
  const url = useImageProtegee(cheminRealisation(prestataireId, photo.id))
  if (!url) {
    return (
      <span className={cn('flex items-center justify-center bg-muted text-muted-foreground', className)}>
        <ImageSquare className="size-8 animate-pulse" aria-hidden />
      </span>
    )
  }
  return <img src={url} alt={photo.legende ?? ''} className={className} draggable={false} />
}

export function GalerieRealisations({
  prestataireId,
  photos,
  ouverte,
  surOuvrir,
}: {
  prestataireId: string
  photos: readonly PhotoRealisation[]
  /** L'indice de la photo affichée en grand, ou null. */
  ouverte: number | null
  surOuvrir: (indice: number | null) => void
}) {
  const dialogue = useRef<HTMLDialogElement>(null)
  const actuelle = ouverte === null ? null : (photos[ouverte] ?? null)

  useEffect(() => {
    const element = dialogue.current
    if (!element) return
    if (actuelle && !element.open) {
      if (typeof element.showModal === 'function') element.showModal()
      else element.setAttribute('open', '')
    } else if (!actuelle && element.open) {
      if (typeof element.close === 'function') element.close()
      else element.removeAttribute('open')
    }
  }, [actuelle])

  const aller = (pas: number) => {
    if (ouverte === null) return
    surOuvrir((ouverte + pas + photos.length) % photos.length)
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {photos.map((photo, i) => (
          <li key={photo.id}>
            <button
              type="button"
              onClick={() => surOuvrir(i)}
              aria-label={`Voir la réalisation ${i + 1}${photo.legende ? ` : ${photo.legende}` : ''}`}
              className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Image
                prestataireId={prestataireId}
                photo={photo}
                className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              {photo.legende && (
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent px-3 pt-6 pb-2 text-left text-xs font-medium text-white">
                  <span className="line-clamp-1">{photo.legende}</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogue}
        aria-label="Réalisation en grand"
        onCancel={(e) => {
          e.preventDefault()
          surOuvrir(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') aller(1)
          else if (e.key === 'ArrowLeft') aller(-1)
        }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80"
      >
        {actuelle && ouverte !== null && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
              <p className="text-sm font-semibold text-white/80 tabular-nums" aria-live="polite">
                {ouverte + 1} / {photos.length}
              </p>
              <button
                type="button"
                onClick={() => surOuvrir(null)}
                aria-label="Fermer"
                autoFocus
                className="flex size-11 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="size-5" weight="bold" aria-hidden />
              </button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
              <Image
                key={actuelle.id}
                prestataireId={prestataireId}
                photo={actuelle}
                className="max-h-full max-w-full rounded-xl object-contain animate-apparition"
              />
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => aller(-1)}
                    aria-label="Réalisation précédente"
                    className="absolute left-3 flex size-12 items-center justify-center rounded-full bg-black/45 ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <CaretLeft className="size-6" weight="bold" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => aller(1)}
                    aria-label="Réalisation suivante"
                    className="absolute right-3 flex size-12 items-center justify-center rounded-full bg-black/45 ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <CaretRight className="size-6" weight="bold" aria-hidden />
                  </button>
                </>
              )}
            </div>
            <p className="min-h-16 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-[15px] text-white/90">
              {actuelle.legende}
            </p>
          </div>
        )}
      </dialog>
    </>
  )
}
