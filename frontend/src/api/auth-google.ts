/**
 * « Continuer avec Google » : POST /auth/google avec le jeton d'identité remis par Google.
 *
 * Réponse : une connexion (compte existant), ou un jeton d'inscription avec l'adresse et le nom
 * vérifiés par Google, à passer à POST /auth/creer-compte (aucun code e-mail à demander).
 * Écrit à la main en attendant la régénération de schema.d.ts (`npm run api:types`).
 */
import { API_BASE } from './client'
import { erreurReseau, versErreurApi } from './erreurs'
import type { Schema } from './types'

export type InscriptionParGoogle = {
  inscription_requise: true
  jeton_inscription: string
  email: string
  nom: string | null
}

export type ReponseGoogle = Schema<'Connexion'> | InscriptionParGoogle

export async function connecterAvecGoogle(credential: string): Promise<ReponseGoogle> {
  let reponse: Response
  try {
    reponse = await globalThis.fetch(`${API_BASE}/api/v1/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    })
  } catch {
    throw erreurReseau()
  }
  const corps: unknown = await reponse.json().catch(() => null)
  if (!reponse.ok) throw versErreurApi(reponse.status, corps)
  return corps as ReponseGoogle
}

export function estInscriptionParGoogle(reponse: ReponseGoogle): reponse is InscriptionParGoogle {
  return 'jeton_inscription' in reponse
}
