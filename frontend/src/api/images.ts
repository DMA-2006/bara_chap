/**
 * Images protégées par le jeton (photo de profil, photo d'un prestataire, réalisations).
 * Une balise <img src> n'envoie pas le jeton : on télécharge l'image, puis on l'affiche
 * depuis une URL locale (blob:), libérée quand le composant disparaît.
 *
 *   const url = useImageProtegee(compte.photo_url)   // string | null
 *   <Avatar nom={nom} photo={url} />
 */
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { jetonCourant } from '@/lib/session'

import { API_BASE } from './client'

async function telechargerImage(chemin: string): Promise<Blob | null> {
  const adresse = new URL(chemin, API_BASE)
  // Le jeton ne part que vers l'API : un chemin absolu vers un autre site ne le reçoit pas.
  if (adresse.origin !== new URL(API_BASE).origin) throw new Error('Image hors de l’API')
  const jeton = jetonCourant()
  const reponse = await fetch(adresse, {
    headers: jeton ? { Authorization: `Bearer ${jeton}` } : {},
  })
  if (reponse.status === 404) return null
  if (!reponse.ok) throw new Error(`Image indisponible (${reponse.status})`)
  return reponse.blob()
}

/** Clé de cache d'une image : à invalider après un envoi (ex. nouvelle photo de profil). */
export const cleImage = (chemin: string) => ['images', chemin] as const

/** `chemin` : chemin d'API (ex. `/api/v1/utilisateurs/{id}/photo`) ou null. Renvoie une URL blob: ou null. */
export function useImageProtegee(chemin: string | null | undefined): string | null {
  const { data } = useQuery({
    queryKey: cleImage(chemin ?? ''),
    queryFn: () => telechargerImage(chemin as string),
    enabled: Boolean(chemin),
    staleTime: 5 * 60_000,
    // Un Blob ne se sérialise pas en JSON : pas de copie hors ligne.
    meta: { persister: false },
  })
  // L'URL est créée dans l'effet, avec sa libération : en StrictMode, React rejoue l'effet, et une
  // URL créée au rendu resterait révoquée (image cassée quand la photo est déjà en cache).
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!data) return
    const adresse = URL.createObjectURL(data)
    // oxlint-disable-next-line react/set-state-in-effect -- ressource externe (URL blob:) liée à la vie du composant
    setUrl(adresse)
    return () => {
      URL.revokeObjectURL(adresse)
      setUrl(null)
    }
  }, [data])
  return url
}
