/**
 * Photos (appareil photo ou galerie) et note vocale à joindre à une demande : deux grosses
 * tuiles colorées, puis les vignettes et le lecteur.
 * Les photos sont réduites dans le téléphone avant l'envoi.
 */
import { Camera, Microphone, Stop, Trash } from '@phosphor-icons/react'
import { useId, useState } from 'react'

import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { useAdresseLocale } from '@/lib/apercu'
import { DUREE_MAX_SECONDES, useEnregistreur } from '@/lib/enregistreur'
import { compresserPhoto } from '@/lib/photo'
import { cn } from '@/lib/utils'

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
    <li className="relative aspect-square overflow-hidden rounded-2xl bg-muted shadow-carte">
      {adresse && <img src={adresse} alt="" className="size-full object-cover" />}
      <button
        type="button"
        onClick={surRetrait}
        aria-label="Retirer la photo"
        className="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
      >
        <Trash className="size-4" aria-hidden />
      </button>
    </li>
  )
}

function LecteurVocal({ note, surRetrait }: { note: Blob; surRetrait: () => void }) {
  const adresse = useAdresseLocale(note)
  return (
    <div className="flex items-center gap-2 rounded-full bg-muted/70 p-1 pl-2">
      {adresse && <audio controls src={adresse} className="h-10 min-w-0 flex-1" />}
      <Bouton variante="discret" taille="petite" onClick={surRetrait} aria-label="Retirer la note vocale">
        <Trash className="size-4" aria-hidden />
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
      surPhotos([...photos, ...(await Promise.all(retenues.map((photo) => compresserPhoto(photo))))])
    } catch {
      setErreur('Une photo n’a pas pu être préparée. Essayez-en une autre.')
    } finally {
      setPreparation(false)
    }
  }

  const tuile =
    'flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl bg-card p-3 text-center text-[14px] font-bold shadow-carte transition-transform duration-150 active:scale-[0.97] aria-disabled:pointer-events-none aria-disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

  return (
    <fieldset className="space-y-3">
      <legend className="sr-only">Photos et note vocale</legend>

      <div className="grid grid-cols-2 gap-3">
        <label
          htmlFor={idPhotos}
          aria-disabled={restantes <= 0 || preparation}
          className={cn(tuile, 'has-focus-visible:ring-2 has-focus-visible:ring-ring')}
        >
          <TuileIcone icone={Camera} teinte="bleu" taille="md" />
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

        {micro.etat === 'enregistrement' ? (
          <button type="button" onClick={micro.arreter} className={cn(tuile, 'bg-destructive text-white')}>
            <span className="flex size-12 animate-pulse items-center justify-center rounded-[14px] bg-white/20">
              <Stop className="size-6" weight="fill" aria-hidden />
            </span>
            Arrêter · {duree(micro.secondes)} / {duree(DUREE_MAX_SECONDES)}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void micro.demarrer()}
            disabled={Boolean(vocal) || micro.etat === 'indisponible' || restantes <= 0}
            aria-disabled={Boolean(vocal) || micro.etat === 'indisponible' || restantes <= 0}
            className={tuile}
          >
            <TuileIcone icone={Microphone} teinte="violet" taille="md" />
            Note vocale
          </button>
        )}
      </div>

      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {photos.map((photo, rang) => (
            <Vignette
              key={`${photo.name}-${photo.lastModified}-${rang}`}
              photo={photo}
              surRetrait={() => surPhotos(photos.filter((_, i) => i !== rang))}
            />
          ))}
        </ul>
      )}

      {vocal && <LecteurVocal note={vocal} surRetrait={() => surVocal(undefined)} />}
      {(micro.etat === 'refuse' || micro.etat === 'trop_long') && <Alerte>{MESSAGES_MICRO[micro.etat]}</Alerte>}
      {erreur && <Alerte>{erreur}</Alerte>}
    </fieldset>
  )
}
