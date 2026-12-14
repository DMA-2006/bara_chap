import { useEffect, useState } from 'react'

import { cheminPhotoPrestataire, type PrestataireResume } from '@/api/annuaire'
import { useImageProtegee } from '@/api/images'
import { Avatar } from '@/composants/Avatar'

/** En dessous, l'image n'est pas un portrait exploitable (vignette, aplat de démonstration). */
const COTE_MIN = 96

/**
 * La photo du prestataire (image protégée par le jeton), ou ses initiales tant qu'elle charge,
 * si elle manque, ou si elle est trop petite pour être un vrai portrait.
 */
export function PhotoPrestataire({
  prestataire,
  className,
}: {
  prestataire: Pick<PrestataireResume, 'id' | 'a_photo' | 'nom'>
  className?: string
}) {
  const url = useImageProtegee(cheminPhotoPrestataire(prestataire))
  const [verifiee, setVerifiee] = useState<string | null>(null)

  useEffect(() => {
    if (!url) return
    let actif = true
    const image = new Image()
    image.onload = () => {
      if (actif && image.naturalWidth >= COTE_MIN && image.naturalHeight >= COTE_MIN) setVerifiee(url)
    }
    image.src = url
    return () => {
      actif = false
    }
  }, [url])

  return <Avatar nom={prestataire.nom} photo={verifiee === url ? url : null} className={className} />
}
