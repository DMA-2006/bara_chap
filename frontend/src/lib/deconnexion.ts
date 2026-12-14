import { api } from '@/api/client'
import { baseEnvois } from '@/lib/file-envoi'
import { clientRequetes, persisteur } from '@/lib/requetes'
import { fermerSession } from '@/lib/session'

/** Efface tout ce qui appartient au compte : jeton, données en cache, envois en attente. */
export async function oublierCompte(): Promise<void> {
  await fermerSession()
  clientRequetes.clear()
  await persisteur.removeClient()
  // Sinon le compte suivant sur ce téléphone les enverrait sous son nom.
  await baseEnvois.envois.clear()
}

export async function deconnecter(): Promise<void> {
  try {
    await api.POST('/api/v1/auth/deconnexion')
  } catch {
    // Hors ligne : la session reste valide côté serveur jusqu'à son expiration.
  }
  await oublierCompte()
}
