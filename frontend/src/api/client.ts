import createClient, { type Middleware } from 'openapi-fetch'

import { erreurReseau, versErreurApi } from '@/api/erreurs'
import { jetonCourant, signalerSessionExpiree } from '@/lib/session'

import type { paths } from './schema'

/**
 * Adresse du back. Vide : même origine (proxy Vite en développement, Nginx en production),
 * ce qui évite tout réglage CORS.
 */
export const API_BASE = import.meta.env.VITE_API_URL || window.location.origin

export function enTeteAutorisation(): Record<string, string> {
  const jeton = jetonCourant()
  return jeton ? { Authorization: `Bearer ${jeton}` } : {}
}

const authentification: Middleware = {
  onRequest({ request }) {
    for (const [nom, valeur] of Object.entries(enTeteAutorisation())) {
      request.headers.set(nom, valeur)
    }
    return request
  },
  onResponse({ response }) {
    if (response.status === 401 && jetonCourant()) signalerSessionExpiree()
    return response
  },
}

/** Client typé à partir de openapi/openapi.json (`npm run api:types`). */
export const api = createClient<paths>({
  baseUrl: API_BASE,
  // Résolu à chaque appel : les tests remplacent fetch après l'import de ce module.
  fetch: (requete) => globalThis.fetch(requete),
})
api.use(authentification)

type Resultat<T> = { data?: T; error?: unknown; response: Response }

/**
 * Attend un appel et renvoie ses données, ou lève une `ErreurApi`.
 * À utiliser dans les `queryFn` et `mutationFn` de TanStack Query.
 */
export async function exiger<T>(appel: Promise<Resultat<T>>): Promise<T> {
  let resultat: Resultat<T>
  try {
    resultat = await appel
  } catch {
    // fetch rejette quand le réseau manque (ou que le serveur est injoignable).
    throw erreurReseau()
  }
  if (!resultat.response.ok) throw versErreurApi(resultat.response.status, resultat.error)
  return resultat.data as T
}
