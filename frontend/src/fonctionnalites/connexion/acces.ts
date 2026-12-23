import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { redirect, useRouter } from '@tanstack/react-router'

import { espaceDuRole, requeteMoi } from '@/api/moi'
import type { MonCompte } from '@/api/types'
import { capacitesDuCompte } from '@/composants/coque/navigation'
import { CLE_APRES_CONNEXION } from '@/fonctionnalites/accueil/cibles'
import { jetonCourant, ouvrirSession } from '@/lib/session'

/** Pour les pages d'accès : déjà connecté, on va directement dans son espace. */
export async function versEspaceSiConnecte(clientRequetes: QueryClient): Promise<void> {
  if (!jetonCourant()) return
  const moi = await clientRequetes.ensureQueryData(requeteMoi)
  throw redirect({ to: espaceDuRole(moi.utilisateur.role) })
}

/** Lit puis efface l'adresse notée par l'accueil (ville ou service touché avant la connexion). */
export function prendreAdresseApresConnexion(): string | null {
  try {
    const adresse = sessionStorage.getItem(CLE_APRES_CONNEXION)
    sessionStorage.removeItem(CLE_APRES_CONNEXION)
    return adresse
  } catch {
    return null
  }
}

/**
 * Une page de l'espace client seulement : chemin interne (`/client/…`), jamais une adresse
 * absolue, `//autre-site`, `\` ou `..`. Et seulement pour un compte client.
 */
export function adresseClientSure(adresse: string | null, moi: MonCompte): string | null {
  if (!adresse || !capacitesDuCompte(moi).client) return null
  const sure =
    adresse.startsWith('/client/') && !adresse.includes('\\') && !adresse.includes('..') && !/\s/.test(adresse)
  return sure ? adresse : null
}

/** Garde le jeton reçu et ouvre l'espace du compte (ou la page notée par l'accueil). */
export function useApresConnexion() {
  const router = useRouter()
  const clientRequetes = useQueryClient()
  return async (jeton: string) => {
    await ouvrirSession(jeton)
    // Rien d'un compte précédent ne doit rester affiché.
    clientRequetes.clear()
    const moi = await clientRequetes.fetchQuery(requeteMoi)
    const adresse = adresseClientSure(prendreAdresseApresConnexion(), moi)
    if (adresse) await router.navigate({ href: adresse })
    else await router.navigate({ to: espaceDuRole(moi.utilisateur.role) })
  }
}
