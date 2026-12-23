/**
 * Les fichiers d'un fil : la photo (vignette, puis plein écran), le document PDF (téléchargé
 * seulement si on le demande : il peut peser quelques Mo) et la note vocale.
 */
import { DownloadSimple, FilePdf, ImageBroken, SpinnerGap, X } from '@phosphor-icons/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { requeteContenuPiece } from '@/api/demandes'
import type { Schema } from '@/api/types'
import { useAdresseLocale } from '@/lib/apercu'
import { cn } from '@/lib/utils'

import { LecteurVocal } from './LecteurVocal'
import { formaterTaille } from './onde'

type Piece = Schema<'PieceResume'>

export function PieceMessage({ piece, deMoi }: { piece: Piece; deMoi: boolean }) {
  if (piece.type === 'vocal') return <LecteurVocal pieceId={piece.id} deMoi={deMoi} />
  if (piece.type === 'document') return <DocumentMessage piece={piece} deMoi={deMoi} />
  return <PhotoMessage pieceId={piece.id} />
}

function PhotoMessage({ pieceId }: { pieceId: string }) {
  const { data, isError } = useQuery(requeteContenuPiece(pieceId))
  const adresse = useAdresseLocale(data)
  const [ouverte, setOuverte] = useState(false)

  return (
    <>
      <button
        type="button"
        disabled={!adresse}
        onClick={() => setOuverte(true)}
        aria-label="Voir la photo en grand"
        className="block w-[min(256px,62vw)] overflow-hidden rounded-2xl bg-black/10"
      >
        {adresse ? (
          <img
            src={adresse}
            alt=""
            className="max-h-80 w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
          />
        ) : isError ? (
          <span className="flex aspect-[4/3] items-center justify-center opacity-70">
            <ImageBroken className="size-7" aria-label="Photo indisponible hors ligne" />
          </span>
        ) : (
          <span className="block aspect-[4/3] animate-pulse" />
        )}
      </button>
      {ouverte && adresse && <Visionneuse adresse={adresse} surFermeture={() => setOuverte(false)} />}
    </>
  )
}

/** La photo en plein écran, sur fond noir ; Échap ou la croix referment. */
function Visionneuse({ adresse, surFermeture }: { adresse: string; surFermeture: () => void }) {
  const dialogue = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialogue.current
    if (element && !element.open) {
      if (typeof element.showModal === 'function') element.showModal()
      else element.setAttribute('open', '')
    }
  }, [])
  return (
    <dialog
      ref={dialogue}
      aria-label="Photo"
      onCancel={(e) => {
        e.preventDefault()
        surFermeture()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) surFermeture()
      }}
      className="visionneuse m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-end gap-2 p-[max(0.75rem,env(safe-area-inset-top))_0.75rem]">
        <a
          href={adresse}
          download="photo.jpg"
          aria-label="Enregistrer la photo"
          className="pointer-events-auto flex size-11 items-center justify-center rounded-full bg-white/12 backdrop-blur-md hover:bg-white/20"
        >
          <DownloadSimple className="size-5" weight="bold" aria-hidden />
        </a>
        <button
          type="button"
          onClick={surFermeture}
          aria-label="Fermer la photo"
          autoFocus
          className="pointer-events-auto flex size-11 items-center justify-center rounded-full bg-white/12 backdrop-blur-md hover:bg-white/20"
        >
          <X className="size-5" weight="bold" aria-hidden />
        </button>
      </div>
      <img
        src={adresse}
        alt=""
        onClick={surFermeture}
        className="visionneuse-photo absolute inset-0 m-auto max-h-full max-w-full object-contain"
      />
    </dialog>
  )
}

function DocumentMessage({ piece, deMoi }: { piece: Piece; deMoi: boolean }) {
  const client = useQueryClient()
  const [charge, setCharge] = useState<'non' | 'en_cours' | 'erreur'>('non')
  const nom = piece.nom ?? 'document.pdf'

  const ouvrir = async () => {
    setCharge('en_cours')
    try {
      const contenu = await client.fetchQuery(requeteContenuPiece(piece.id))
      const adresse = URL.createObjectURL(new Blob([contenu], { type: 'application/pdf' }))
      const lien = document.createElement('a')
      lien.href = adresse
      lien.download = nom
      lien.click()
      window.setTimeout(() => URL.revokeObjectURL(adresse), 60_000)
      setCharge('non')
    } catch {
      setCharge('erreur')
    }
  }

  return (
    <button
      type="button"
      onClick={() => void ouvrir()}
      disabled={charge === 'en_cours'}
      aria-label={`Télécharger ${nom}`}
      className={cn(
        'flex w-[min(260px,62vw)] items-center gap-3 rounded-2xl p-2.5 text-left transition-colors',
        deMoi ? 'bg-white/15 hover:bg-white/22' : 'bg-muted/70 hover:bg-muted',
      )}
    >
      <span
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-xl',
          deMoi ? 'bg-white text-primary' : 'bg-red-600 text-white',
        )}
      >
        <FilePdf className="size-6" weight="fill" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] leading-tight font-bold">{nom}</span>
        <span className={cn('block text-[12px] font-semibold', deMoi ? 'text-white/75' : 'text-muted-foreground')}>
          {charge === 'erreur' ? 'Indisponible, réessayez' : `PDF · ${formaterTaille(piece.taille)}`}
        </span>
      </span>
      {charge === 'en_cours' ? (
        <SpinnerGap className="size-5 shrink-0 animate-spin" aria-hidden />
      ) : (
        <DownloadSimple className="size-5 shrink-0" weight="bold" aria-hidden />
      )}
    </button>
  )
}
