import { useQuery } from '@tanstack/react-query'
import { Images, ImageSquare } from '@phosphor-icons/react'
import { useState } from 'react'

import { envoyerFichiers, FICHIERS_MAX, peutAjouterFichiers, requetePieces, type Statut } from '@/api/demandes'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, Rubrique } from '@/composants/ui/carte'
import type { Envoi } from '@/lib/file-envoi'

import { ChoixFichiers } from './ChoixFichiers'
import { EnvoisEnAttente } from './EnvoisEnAttente'
import { VignettePiece } from './VignettePiece'

export function SectionFichiers({ demandeId, statut, envois }: { demandeId: string; statut: Statut; envois: Envoi[] }) {
  const { data: pieces = [] } = useQuery(requetePieces(demandeId))
  const [photos, setPhotos] = useState<File[]>([])
  const [vocal, setVocal] = useState<Blob>()
  const [ajout, setAjout] = useState(false)

  // Les fichiers des messages ne comptent pas dans la limite de la demande.
  const deLaDemande = pieces.filter((piece) => piece.phase === 'demande')
  const photosRecues = deLaDemande.filter((piece) => piece.type === 'photo')
  const vocauxRecus = deLaDemande.filter((piece) => piece.type === 'vocal')
  const places = FICHIERS_MAX - deLaDemande.length - envois.length

  const envoyer = async () => {
    await envoyerFichiers(demandeId, photos, vocal)
    setPhotos([])
    setVocal(undefined)
    setAjout(false)
  }

  return (
    <Rubrique titre="Photos et notes vocales">
      <Carte className="space-y-4">
        {deLaDemande.length === 0 && envois.length === 0 && (
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Images className="size-[18px]" aria-hidden />
            </span>
            <p className="text-sm text-muted-foreground">Aucun fichier joint.</p>
          </div>
        )}
        {photosRecues.length > 0 && (
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {photosRecues.map((piece) => (
              <li key={piece.id}>
                <VignettePiece piece={piece} />
              </li>
            ))}
          </ul>
        )}
        {vocauxRecus.map((piece) => (
          <VignettePiece key={piece.id} piece={piece} />
        ))}
        <EnvoisEnAttente envois={envois} />

        {peutAjouterFichiers(statut) &&
          places > 0 &&
          (ajout ? (
            <div className="space-y-3">
              <ChoixFichiers photos={photos} surPhotos={setPhotos} vocal={vocal} surVocal={setVocal} places={places} />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Bouton onClick={() => void envoyer()} disabled={photos.length === 0 && !vocal}>
                  Envoyer
                </Bouton>
                <Bouton variante="discret" onClick={() => setAjout(false)}>
                  Annuler
                </Bouton>
              </div>
            </div>
          ) : (
            <Bouton variante="doux" className="w-full sm:w-auto" onClick={() => setAjout(true)}>
              <ImageSquare className="size-4" aria-hidden />
              Ajouter des fichiers
            </Bouton>
          ))}
      </Carte>
    </Rubrique>
  )
}
