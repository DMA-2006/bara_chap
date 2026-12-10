/**
 * Photos (appareil photo ou galerie) et note vocale à joindre à une demande.
 * Les photos sont réduites dans le téléphone avant l'envoi.
 */
import { Camera, Mic, Square, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'

import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { useAdresseLocale } from '@/lib/apercu'
import { DUREE_MAX_SECONDES, useEnregistreur } from '@/lib/enregistreur'
import { compresserPhoto } from '@/lib/photo'

const MESSAGES_MICRO = {
  refuse: 'Micro refusé. Autorisez-le dans les réglages du navigateur.',
  indisponible: 'Ce navigateur ne permet pas d’enregistrer une note vocale.',
  trop_long: 'Note trop lourde. Enregistrez un message plus court.',
} as const

function duree(secondes: number): string {
  return `${Math.floor(secondes / 60)}:${String(secondes % 60).padStart(2, '0')}`
}

function Vignette({ photo, surRetrait }: { photo: File; surRetrait: () => void }) {
  const adresse = useAdresseLocale(photo)
  return (
    <li className="relative aspect-square overflow-hidden rounded-md border bg-muted">
      {adresse && <img src={adresse} alt="" className="size-full object-cover" />}
      <button
        type="button"
        onClick={surRetrait}
        aria-label="Retirer la photo"
        className="absolute right-1 top-1 rounded-full bg-background/90 p-1.5 shadow"
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </li>
  )
}

function LecteurVocal({ note, surRetrait }: { note: Blob; surRetrait: () => void }) {
  const adresse = useAdresseLocale(note)
  return (
    <div className="flex items-center gap-2">
      {adresse && <audio controls src={adresse} className="h-10 flex-1" />}
      <Bouton variante="discret" taille="petite" onClick={surRetrait} aria-label="Retirer la note vocale">
        <Trash2 className="size-4" aria-hidden />
      </Bouton>
    </div>
  )
}

interface ChoixFichiersProps {
  photos: File[]
  surPhotos: (photos: File[]) => void
  vocal: Blob | undefined
  surVocal: (vocal: Blob | undefined) => void
  /** Fichiers encore acceptés par le back pour cette demande (10 au total). */
  places: number
}

export function ChoixFichiers({ photos, surPhotos, vocal, surVocal, places }: ChoixFichiersProps) {
  const idPhotos = useId()
  const [preparation, setPreparation] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const micro = useEnregistreur(surVocal)
  const restantes = places - photos.length - (vocal ? 1 : 0)

  const ajouter = async (choisies: FileList | null) => {
    if (!choisies?.length) return
    setErreur(undefined)
    const retenues = [...choisies].filter((f) => f.type.startsWith('image/')).slice(0, Math.max(restantes, 0))
    if (retenues.length < choisies.length) setErreur(`${places} fichiers au plus par demande.`)
    setPreparation(true)
    try {
      surPhotos([...photos, ...(await Promise.all(retenues.map(compresserPhoto)))])
    } catch {
      setErreur('Une photo n’a pas pu être préparée. Essayez-en une autre.')
    } finally {
      setPreparation(false)
    }
  }

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Photos et note vocale</legend>
      <p className="text-sm text-muted-foreground">
        Montrez la panne : l’appareil, l’endroit, une plaque signalétique. Une note vocale aide aussi.
      </p>

      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((photo, rang) => (
            <Vignette
              key={`${photo.name}-${photo.lastModified}-${rang}`}
              photo={photo}
              surRetrait={() => surPhotos(photos.filter((_, i) => i !== rang))}
            />
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <label
          htmlFor={idPhotos}
          aria-disabled={restantes <= 0 || preparation}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border bg-background px-4 text-sm font-medium hover:bg-muted aria-disabled:pointer-events-none aria-disabled:opacity-50"
        >
          <Camera className="size-4" aria-hidden />
          {preparation ? 'Préparation…' : 'Ajouter des photos'}
        </label>
        <input
          id={idPhotos}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          disabled={restantes <= 0 || preparation}
          onChange={(e) => {
            void ajouter(e.target.files)
            e.target.value = ''
          }}
        />

        {!vocal && micro.etat !== 'indisponible' && micro.etat !== 'enregistrement' && (
          <Bouton variante="contour" onClick={() => void micro.demarrer()} disabled={restantes <= 0}>
            <Mic className="size-4" aria-hidden />
            Enregistrer une note vocale
          </Bouton>
        )}
        {micro.etat === 'enregistrement' && (
          <Bouton variante="danger" onClick={micro.arreter}>
            <Square className="size-4" aria-hidden />
            Arrêter · {duree(micro.secondes)} / {duree(DUREE_MAX_SECONDES)}
          </Bouton>
        )}
      </div>

      {vocal && <LecteurVocal note={vocal} surRetrait={() => surVocal(undefined)} />}
      {(micro.etat === 'refuse' || micro.etat === 'trop_long') && <Alerte>{MESSAGES_MICRO[micro.etat]}</Alerte>}
      {erreur && <Alerte>{erreur}</Alerte>}
    </fieldset>
  )
}
