/**
 * Profil public du prestataire (ce que voient les clients dans l'annuaire), galerie de
 * réalisations, activité du mois et numéro Mobile Money.
 *
 * Ces écrans travaillent en ligne : le prestataire veut voir tout de suite son profil à jour.
 * La photo de réalisation est réduite avant l'envoi (le back la réécrit de toute façon).
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'
import { nouvelIdentifiant } from '@/lib/identifiant'
import { compresserPhoto } from '@/lib/photo'

import type { operations } from './schema'

export type MonProfilPrestataire = Schema<'MonProfilPrestataire'>
export type ProfilPublic = Schema<'PrestataireProfil'>
export type Plage = Schema<'Plage'>
export type Jour = Schema<'Jour'>
export type PhotoRealisation = Schema<'PhotoLue'>
export type ActivitePrestataire = Schema<'ActivitePrestataire'>
export type ModificationProfil =
  operations['modifier_mon_profil_api_v1_moi_prestataire_patch']['requestBody']['content']['application/json']

/** Taille de la galerie et de la description, fixées par le back. */
export const REALISATIONS_MAX = 12
export const DESCRIPTION_MAX = 600
export const LEGENDE_MAX = 140

export const BADGES: Readonly<Record<string, string>> = {
  valide: 'Validé par BARA’CHAP',
  email_confirme: 'E-mail confirmé',
  telephone: 'Téléphone renseigné',
  photo: 'Photo de profil',
  reference: 'Référence fournie',
}

export const CLE_PROFIL_PRESTATAIRE = ['profil-prestataire'] as const

export const requeteMonProfil = queryOptions({
  queryKey: [...CLE_PROFIL_PRESTATAIRE, 'moi'],
  queryFn: () => exiger(api.GET('/api/v1/moi/prestataire')),
})

/** Le profil tel que l'annuaire le montre aux clients (404 tant qu'il n'y figure pas). */
export const requeteProfilPublic = (id: string) =>
  queryOptions({
    queryKey: [...CLE_PROFIL_PRESTATAIRE, 'public', id],
    queryFn: () =>
      exiger(api.GET('/api/v1/prestataires/{prestataire_id}', { params: { path: { prestataire_id: id } } })),
    retry: false,
  })

export const requeteActivite = queryOptions({
  queryKey: ['activite', 'moi'],
  queryFn: () => exiger(api.GET('/api/v1/moi/activite')),
  staleTime: 60_000,
})

export function modifierProfil(changements: ModificationProfil) {
  return exiger(api.PATCH('/api/v1/moi/prestataire', { body: changements }))
}

/** Chemin (protégé) d'une photo de la galerie, à lire avec `useImageProtegee`. */
export const cheminRealisation = (prestataireId: string, photoId: string) =>
  `/api/v1/prestataires/${prestataireId}/realisations/${photoId}`

/** Chemin (protégé) de la photo de profil publique. */
export const cheminPhotoPrestataire = (prestataireId: string) => `/api/v1/prestataires/${prestataireId}/photo`

export async function ajouterRealisation(fichier: File, legende: string): Promise<PhotoRealisation> {
  const photo = await compresserPhoto(fichier)
  const cle = nouvelIdentifiant()
  const texte = legende.trim()
  return exiger(
    api.POST('/api/v1/moi/realisations', {
      body: { fichier: photo as unknown as string, legende: texte || null, cle_envoi: cle },
      bodySerializer: () => {
        const formulaire = new FormData()
        formulaire.append('fichier', photo, photo.name || 'realisation.jpg')
        if (texte) formulaire.append('legende', texte)
        formulaire.append('cle_envoi', cle)
        return formulaire
      },
    }),
  )
}

export function supprimerRealisation(photoId: string) {
  return exiger(api.DELETE('/api/v1/moi/realisations/{photo_id}', { params: { path: { photo_id: photoId } } }))
}

/** Code secret demandé seulement si le compte en a un (`a_code_secret`). */
export function changerNumeroPaiement(numero: string, codeSecret?: string, moyen: Schema<'MoyenMobile'> | null = null) {
  return exiger(
    api.PUT('/api/v1/moi/numero-paiement', {
      body: { numero_paiement: numero, moyen_paiement: moyen, ...(codeSecret ? { code_secret: codeSecret } : {}) },
    }),
  )
}
