import { useImageProtegee } from '@/api/images'
import { Avatar } from '@/composants/Avatar'

/** La photo d'un prestataire (lue avec le jeton), ou ses initiales. */
export function AvatarPrestataire({
  id,
  nom,
  aPhoto,
  className,
}: {
  id: string
  nom: string
  aPhoto: boolean
  className?: string
}) {
  const photo = useImageProtegee(aPhoto ? `/api/v1/prestataires/${id}/photo` : null)
  return <Avatar nom={nom} photo={photo} className={className} />
}
