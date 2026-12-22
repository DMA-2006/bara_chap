/**
 * L'administration de la plateforme, réservée à l'administrateur : comptes et personnel,
 * paramètres métier, tâches planifiées, journal des consultations de données sensibles.
 *
 * Les listes du back n'ont pas de total : on demande une ligne de plus que la page pour savoir
 * s'il existe une suite (`pageServeur`).
 */
import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Role, Schema } from '@/api/types'

export type UtilisateurAdmin = Schema<'UtilisateurLu'>
export type CreationPersonnel = Schema<'PersonnelCreation'>
export type ModificationUtilisateur = Schema<'UtilisateurModification'>
export type Parametre = Schema<'ParametreLu'>
export type Tache = Schema<'TacheLue'>
export type Consultation = Schema<'ConsultationLue'>
export type ObjetConsulte = Schema<'ObjetConsulte'>

export const CLE_ADMINISTRATION = ['administration'] as const
export const CLE_UTILISATEURS = [...CLE_ADMINISTRATION, 'utilisateurs'] as const
export const CLE_PARAMETRES = [...CLE_ADMINISTRATION, 'parametres'] as const

/** Le nombre de lignes par page des listes d'administration. */
export const TAILLE_PAGE = 30

export type PageServeur<T> = { elements: T[]; suite: boolean }

/** Coupe la ligne en trop demandée au back : sa présence dit qu'une page suivante existe. */
export function pageServeur<T>(lignes: readonly T[], taille = TAILLE_PAGE): PageServeur<T> {
  return { elements: lignes.slice(0, taille), suite: lignes.length > taille }
}

const fenetre = (page: number) => ({ limite: TAILLE_PAGE + 1, decalage: (page - 1) * TAILLE_PAGE })

export const LIBELLES_ROLES: Readonly<Record<Role, string>> = {
  client: 'Client',
  reparateur: 'Réparateur',
  operateur: 'Opérateur',
  admin: 'Administrateur',
}

export const requeteUtilisateurs = (role: Role | undefined, page: number, recherche = '') =>
  queryOptions({
    queryKey: [...CLE_UTILISATEURS, role ?? 'tous', recherche.trim(), page],
    queryFn: async () =>
      pageServeur(
        await exiger(
          api.GET('/api/v1/admin/utilisateurs', {
            params: { query: { role, q: recherche.trim() || undefined, ...fenetre(page) } },
          }),
        ),
      ),
    placeholderData: keepPreviousData,
  })

/** Combien de comptes par rôle, et combien sont désactivés. */
export const requeteComptesUtilisateurs = queryOptions({
  queryKey: [...CLE_ADMINISTRATION, 'comptes-utilisateurs'],
  queryFn: () => exiger(api.GET('/api/v1/admin/utilisateurs/comptes')),
})

export function creerPersonnel(saisie: CreationPersonnel) {
  return exiger(api.POST('/api/v1/admin/utilisateurs', { body: saisie }))
}

export function modifierUtilisateur(utilisateurId: string, changements: ModificationUtilisateur) {
  return exiger(
    api.PATCH('/api/v1/admin/utilisateurs/{utilisateur_id}', {
      params: { path: { utilisateur_id: utilisateurId } },
      body: changements,
    }),
  )
}

export const requeteParametres = queryOptions({
  queryKey: CLE_PARAMETRES,
  queryFn: () => exiger(api.GET('/api/v1/admin/parametres')),
})

export function modifierParametre(cle: string, valeur: number) {
  return exiger(api.PUT('/api/v1/admin/parametres/{cle}', { params: { path: { cle } }, body: { valeur } }))
}

export const requeteTaches = queryOptions({
  queryKey: [...CLE_ADMINISTRATION, 'taches'],
  queryFn: () => exiger(api.GET('/api/v1/admin/taches')),
  // L'écran sert à surveiller : il se tient à jour tout seul.
  refetchInterval: 60_000,
})

export const LIBELLES_OBJETS: Readonly<Record<ObjetConsulte, string>> = {
  dossier: 'Dossier d’inscription',
  piece_identite: 'Pièce d’identité',
  preuve: 'Preuve de savoir-faire',
}

export const requeteConsultations = (page: number) =>
  queryOptions({
    queryKey: [...CLE_ADMINISTRATION, 'consultations', page],
    queryFn: async () =>
      pageServeur(await exiger(api.GET('/api/v1/admin/consultations', { params: { query: fenetre(page) } }))),
    placeholderData: keepPreviousData,
  })
