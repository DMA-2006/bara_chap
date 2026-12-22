/** Les actions de sécurité du compte qui ne passent pas par les formulaires. */
import { API_BASE, enTeteAutorisation } from '@/api/client'
import { erreurReseau, versErreurApi } from '@/api/erreurs'

async function envoyer(chemin: string, init: RequestInit): Promise<void> {
  let reponse: Response
  try {
    reponse = await globalThis.fetch(`${API_BASE}${chemin}`, init)
  } catch {
    throw erreurReseau()
  }
  if (!reponse.ok) {
    const corps: unknown = await reponse.json().catch(() => undefined)
    throw versErreurApi(reponse.status, corps)
  }
}

/**
 * PUT /moi/mot-de-passe : nouveau mot de passe, avec l'ancien (vide pour un compte ouvert avec
 * Google qui n'en a pas encore). Les autres sessions sont fermées, celle-ci reste ouverte.
 */
export function changerMotDePasse(ancien: string, nouveau: string): Promise<void> {
  return envoyer('/api/v1/moi/mot-de-passe', {
    method: 'PUT',
    headers: { ...enTeteAutorisation(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ancien: ancien || null, nouveau }),
  })
}

/**
 * POST /auth/deconnexion-partout : ferme toutes les sessions du compte, sur tous les appareils.
 * Appel direct (et non `api.POST`) tant que `npm run api:types` n'a pas ajouté la route aux
 * types générés ; la réponse est vide (204).
 */
export function deconnecterPartout(): Promise<void> {
  return envoyer('/api/v1/auth/deconnexion-partout', { method: 'POST', headers: enTeteAutorisation() })
}
