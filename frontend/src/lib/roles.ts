import { redirect } from '@tanstack/react-router'

import { espaceDuRole } from '@/api/moi'
import type { MonCompte, Role } from '@/api/types'
import { ACCUEIL_DU_MODE, capacitesDuCompte, modesDuCompte } from '@/composants/coque/navigation'

/** À appeler dans le beforeLoad d'un espace : renvoie un rôle non admis vers son propre espace. */
export function exigerRole(role: Role, admis: readonly Role[]): void {
  if (!admis.includes(role)) throw redirect({ to: espaceDuRole(role) })
}

/** L'accueil du premier mode du compte (celui de son rôle pour le personnel). */
export function espaceDuCompte(moi: MonCompte): '/client' | '/reparateur' | '/equipe' {
  const { role } = moi.utilisateur
  const premier = modesDuCompte(role, capacitesDuCompte(moi))[0]
  return premier ? ACCUEIL_DU_MODE[premier] : espaceDuRole(role)
}

/**
 * Pour les espaces client et prestataire : un compte qui a les deux capacités ouvre les deux ;
 * sinon, retour vers l'accueil de son propre espace.
 */
export function exigerCapacite(moi: MonCompte, capacite: 'client' | 'prestataire'): void {
  if (!capacitesDuCompte(moi)[capacite]) throw redirect({ to: espaceDuCompte(moi) })
}

/** Les pages de « Mon compte » qui ne conviennent pas à tous les comptes. */
export type PageCompte = 'devenir-client' | 'devenir-prestataire' | 'position'

/**
 * Où renvoyer un compte qui ouvre une page de « Mon compte » qui ne le concerne pas
 * (`null` : il y a droit). Le personnel n'a ni activité client ni activité prestataire ; une
 * activité déjà ouverte mène à son espace ; un prestataire sans lieu client règle sa position
 * dans son espace. Le serveur refuse de toute façon : ceci évite d'afficher un écran inutile.
 */
export function redirectionCompte(
  moi: MonCompte,
  page: PageCompte,
): '/client' | '/reparateur' | '/reparateur/position' | '/equipe' | null {
  const { role } = moi.utilisateur
  if (role === 'operateur' || role === 'admin') return '/equipe'
  const { client, prestataire } = capacitesDuCompte(moi)
  if (page === 'devenir-client') return client ? '/client' : null
  if (page === 'devenir-prestataire') return prestataire ? '/reparateur' : null
  if (moi.entreprise) return null
  return prestataire ? '/reparateur/position' : null
}

/** À appeler dans le beforeLoad d'une page de « Mon compte » réservée (voir redirectionCompte). */
export function exigerPageCompte(moi: MonCompte, page: PageCompte): void {
  const destination = redirectionCompte(moi, page)
  if (destination) throw redirect({ to: destination })
}
