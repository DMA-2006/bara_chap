import { useQuery } from '@tanstack/react-query'
import { ImageOff } from 'lucide-react'

import { requeteContenuPiece } from '@/api/demandes'
import type { Schema } from '@/api/types'
import { useAdresseLocale } from '@/lib/apercu'

/** Photo ou note vocale reçue par le serveur, lue avec le jeton de connexion. */
export function VignettePiece({ piece }: { piece: Schema<'PieceResume'> }) {
  const { data, isError } = useQuery(requeteContenuPiece(piece.id))
  const adresse = useAdresseLocale(data)

  if (piece.type === 'vocal') {
    return adresse ? (
      <audio controls src={adresse} className="h-10 w-full" />
    ) : (
      <div className="h-10 animate-pulse rounded-md bg-muted" />
    )
  }
  return (
    <div className="aspect-square overflow-hidden rounded-md border bg-muted">
      {adresse ? (
        <a href={adresse} target="_blank" rel="noreferrer" aria-label="Agrandir la photo">
          <img src={adresse} alt="" className="size-full object-cover" />
        </a>
      ) : isError ? (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <ImageOff className="size-6" aria-label="Photo indisponible hors ligne" />
        </div>
      ) : (
        <div className="size-full animate-pulse" />
      )}
    </div>
  )
}
