import { useQuery } from '@tanstack/react-query'
import { ImageBroken } from '@phosphor-icons/react'

import { requeteContenuPiece } from '@/api/demandes'
import type { Schema } from '@/api/types'
import { LecteurVocal } from '@/fonctionnalites/messagerie/LecteurVocal'
import { useAdresseLocale } from '@/lib/apercu'

/** Photo ou note vocale reçue par le serveur, lue avec le jeton de connexion. */
export function VignettePiece({ piece }: { piece: Schema<'PieceResume'> }) {
  const { data, isError } = useQuery(requeteContenuPiece(piece.id))
  const adresse = useAdresseLocale(data)

  if (piece.type === 'vocal') {
    return (
      <div className="w-fit rounded-3xl bg-muted/60 px-3 py-2">
        <LecteurVocal pieceId={piece.id} deMoi={false} />
      </div>
    )
  }
  return (
    <div className="aspect-square overflow-hidden rounded-2xl bg-muted ring-1 ring-black/5">
      {adresse ? (
        <a href={adresse} target="_blank" rel="noreferrer" aria-label="Agrandir la photo" className="block size-full">
          <img src={adresse} alt="" className="size-full object-cover transition-transform hover:scale-105" />
        </a>
      ) : isError ? (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <ImageBroken className="size-6" aria-label="Photo indisponible hors ligne" />
        </div>
      ) : (
        <div className="size-full animate-pulse" />
      )}
    </div>
  )
}
