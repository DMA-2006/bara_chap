/**
 * La photo de l'en-tête en dégradé de « Mon compte » (v5, blanc sur la marque) : prendre ou choisir une photo, la voir en
 * aperçu, puis l'enregistrer (PUT /moi/photo). Le champ fichier est exposé par `refFichier`
 * pour qu'un autre bouton (badge « Photo de profil ») puisse l'ouvrir.
 */
import { Camera } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type RefObject, useEffect, useMemo, useState } from 'react'

import { messageErreur } from '@/api/erreurs'
import { cleImage, useImageProtegee } from '@/api/images'
import { envoyerPhotoProfil } from '@/api/moi'
import type { MonCompte } from '@/api/types'
import { Avatar } from '@/composants/Avatar'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'

import { useRafraichirCompte } from './donnees'

const FORMATS = 'image/jpeg,image/png,image/webp'

/**
 * Rend deux blocs frères : la photo (avec son bouton appareil) et, une fois une image choisie,
 * le panneau « Nouvelle photo ». Le parent les range (`flex-wrap` : le panneau prend toute la ligne).
 */
export function PhotoProfil({ moi, refFichier }: { moi: MonCompte; refFichier: RefObject<HTMLInputElement | null> }) {
  const photo = useImageProtegee(moi.photo_url)
  const [choisie, setChoisie] = useState<File | null>(null)
  const clientRequetes = useQueryClient()
  const rafraichir = useRafraichirCompte()

  const apercu = useMemo(() => (choisie ? URL.createObjectURL(choisie) : null), [choisie])
  useEffect(
    () => () => {
      if (apercu) URL.revokeObjectURL(apercu)
    },
    [apercu],
  )

  const envoi = useMutation({
    mutationFn: envoyerPhotoProfil,
    onSuccess: async () => {
      await rafraichir()
      const chemin = clientRequetes.getQueryData<MonCompte>(['moi'])?.photo_url ?? moi.photo_url
      if (chemin) await clientRequetes.invalidateQueries({ queryKey: cleImage(chemin) })
      setChoisie(null)
    },
  })

  return (
    <>
      <div className="relative shrink-0">
        <Avatar
          nom={moi.utilisateur.nom}
          photo={apercu ?? photo}
          className="size-[76px] text-2xl shadow-[0_12px_30px_-12px_rgb(90_10_10/0.6)] ring-[3px] ring-white lg:size-24 lg:text-3xl"
        />
        <button
          type="button"
          onClick={() => refFichier.current?.click()}
          aria-label={moi.a_photo ? 'Changer ma photo de profil' : 'Ajouter une photo de profil'}
          className="absolute -right-2 -bottom-2 flex size-10 items-center justify-center rounded-full bg-white text-primary shadow-md transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
        >
          <Camera className="size-5" weight="fill" aria-hidden />
        </button>
        <input
          ref={refFichier}
          type="file"
          accept={FORMATS}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(evenement) => {
            const fichier = evenement.target.files?.[0]
            evenement.target.value = ''
            if (fichier) {
              envoi.reset()
              setChoisie(fichier)
            }
          }}
        />
      </div>
      {choisie && (
        <div className="flex basis-full flex-col gap-2 animate-apparition">
          <p className="text-sm font-semibold text-white">Nouvelle photo</p>
          {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
          <div className="flex gap-2">
            <Bouton
              variante="verre"
              className="flex-1"
              disabled={envoi.isPending}
              onClick={() => {
                envoi.reset()
                setChoisie(null)
              }}
            >
              Annuler
            </Bouton>
            <Bouton
              variante="clair"
              className="flex-1 text-primary-fonce"
              disabled={envoi.isPending}
              onClick={() => envoi.mutate(choisie)}
            >
              {envoi.isPending ? 'Envoi…' : 'Enregistrer'}
            </Bouton>
          </div>
        </div>
      )}
    </>
  )
}
