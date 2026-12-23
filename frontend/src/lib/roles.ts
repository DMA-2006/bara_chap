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
