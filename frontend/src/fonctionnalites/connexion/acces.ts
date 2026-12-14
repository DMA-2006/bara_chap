import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { redirect, useRouter } from '@tanstack/react-router'

import { espaceDuRole, requeteMoi } from '@/api/moi'
import { jetonCourant, ouvrirSession } from '@/lib/session'

/** Pour les pages d'accès : déjà connecté, on va directement dans son espace. */
export async function versEspaceSiConnecte(clientRequetes: QueryClient): Promise<void> {
  if (!jetonCourant()) return
  const moi = await clientRequetes.ensureQueryData(requeteMoi)
  throw redirect({ to: espaceDuRole(moi.utilisateur.role) })
}

/** Garde le jeton reçu et ouvre l'espace du compte. */
export function useApresConnexion() {
  const router = useRouter()
  const clientRequetes = useQueryClient()
  return async (jeton: string) => {
    await ouvrirSession(jeton)
    // Rien d'un compte précédent ne doit rester affiché.
    clientRequetes.clear()
    const moi = await clientRequetes.fetchQuery(requeteMoi)
    await router.navigate({ to: espaceDuRole(moi.utilisateur.role) })
  }
}
