import { Camera } from 'lucide-react'
import { type ReactNode, useId } from 'react'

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
        className="sr-only"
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
          'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold focus-within:ring-2',
          variante === 'principal' ? 'bg-primary text-primary-foreground' : 'border bg-background hover:bg-muted',
          desactive && 'pointer-events-none opacity-50',
        )}
      >
        <Camera className="size-4" aria-hidden />
        {children}
      </label>
    </>
  )
}
