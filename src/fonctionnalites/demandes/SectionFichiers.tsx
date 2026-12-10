import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { envoyerFichiers, FICHIERS_MAX, peutAjouterFichiers, requetePieces, type Statut } from '@/api/demandes'
import { Bouton } from '@/composants/ui/bouton'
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
    <section className="space-y-3">
      <h2 className="font-semibold">Photos et notes vocales</h2>
      {deLaDemande.length === 0 && envois.length === 0 && (
        <p className="text-sm text-muted-foreground">Aucun fichier joint.</p>
      )}
      {photosRecues.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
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
          <div className="space-y-3 rounded-lg border bg-background p-4">
            <ChoixFichiers photos={photos} surPhotos={setPhotos} vocal={vocal} surVocal={setVocal} places={places} />
            <div className="flex gap-2">
              <Bouton onClick={() => void envoyer()} disabled={photos.length === 0 && !vocal}>
                Envoyer
              </Bouton>
              <Bouton variante="discret" onClick={() => setAjout(false)}>
                Annuler
              </Bouton>
            </div>
          </div>
        ) : (
          <Bouton variante="contour" onClick={() => setAjout(true)}>
            Ajouter des fichiers
          </Bouton>
        ))}
    </section>
  )
}
