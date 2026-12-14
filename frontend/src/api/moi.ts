import { type QueryClient, queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Role, Schema } from '@/api/types'
import { compresserPhoto } from '@/lib/photo'

export const requeteMoi = queryOptions({
  queryKey: ['moi'],
  queryFn: () => exiger(api.GET('/api/v1/moi')),
  staleTime: 5 * 60_000,
})

export type Espace = '/client' | '/reparateur' | '/equipe'

export function espaceDuRole(role: Role): Espace {
  switch (role) {
    case 'client':
      return '/client'
    case 'reparateur':
      return '/reparateur'
    case 'operateur':
    case 'admin':
      return '/equipe'
  }
}

/*
 * Mon compte : profil, photo, code secret, capacités. Ces écrans travaillent en ligne ;
 * après un changement, `rafraichirMoi()` relit GET /moi (coque, gardes de route).
 */

export type ModificationCompte = Schema<'app__modules__auth__schemas_moi__ProfilModification'>
export type CorpsDevenirClient = Schema<'DevenirClient'>
export type CorpsDevenirPrestataire = Schema<'DevenirPrestataire'>

/** Relit le compte tout de suite (le cache sert aussi aux gardes des espaces). */
export function rafraichirMoi(clientRequetes: QueryClient) {
  return clientRequetes.fetchQuery({ ...requeteMoi, staleTime: 0 })
}

export function modifierCompte(changements: ModificationCompte) {
  return exiger(api.PATCH('/api/v1/moi', { body: changements }))
}

/** Photo de profil, réduite avant l'envoi (le back la réécrit en JPEG sans métadonnées). */
export async function envoyerPhotoProfil(fichier: File) {
  const photo = await compresserPhoto(fichier)
  return exiger(
    api.PUT('/api/v1/moi/photo', {
      body: { fichier: photo as unknown as string },
      bodySerializer: () => {
        const formulaire = new FormData()
        formulaire.append('fichier', photo, photo.name || 'photo.jpg')
        return formulaire
      },
    }),
  )
}

export function changerCodeSecret(motDePasse: string, code: string) {
  return exiger(api.PUT('/api/v1/moi/code-secret', { body: { mot_de_passe: motDePasse, code_secret: code } }))
}

export function devenirClient(corps: CorpsDevenirClient) {
  return exiger(api.POST('/api/v1/moi/client', { body: corps }))
}

export function devenirPrestataire(corps: CorpsDevenirPrestataire) {
  return exiger(api.POST('/api/v1/moi/prestataire', { body: corps }))
}

export type ModificationLieuClient = Pick<Schema<'EntrepriseModification'>, 'commune' | 'adresse'>

/** Commune et repère habituels d'un client (PATCH /moi/entreprise). */
export function modifierMonLieu(lieu: ModificationLieuClient) {
  return exiger(api.PATCH('/api/v1/moi/entreprise', { body: lieu }))
}
