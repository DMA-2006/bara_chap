import { Camera } from '@phosphor-icons/react'
import { type ReactNode, useId } from 'react'

import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { cn } from '@/lib/utils'

/**
 * Prendre des photos (appareil photo arrière par défaut) ou les choisir dans la galerie.
 * Un `<label>` sur un champ caché : seul moyen d'ouvrir l'appareil photo partout, iOS compris.
 */
export function BoutonPhotos({
  children,
  surPhotos,
  multiple = true,
  desactive = false,
  variante = 'contour',
}: {
  children: ReactNode
  surPhotos: (photos: File[]) => void
  multiple?: boolean
  desactive?: boolean
  variante?: 'principal' | 'contour'
}) {
  const id = useId()
  return (
    <>
      <input
        id={id}
        type="file"
        accept="image/*"
        capture="environment"
        multiple={multiple}
        className="peer sr-only"
        disabled={desactive}
        onChange={(e) => {
          const photos = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (photos.length > 0) surPhotos(photos)
        }}
      />
      <label
        htmlFor={id}
        className={cn(
          variantesBouton({ variante }),
          'cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-ring',
          desactive && 'pointer-events-none opacity-50',
        )}
      >
        <Camera className="size-4" aria-hidden />
        {children}
      </label>
    </>
  )
}
