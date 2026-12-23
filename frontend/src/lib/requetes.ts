import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { QueryClient } from '@tanstack/react-query'
import { createStore, del, get, set } from 'idb-keyval'

import { ErreurApi } from '@/api/erreurs'

const UNE_JOURNEE = 24 * 60 * 60_000

function reessayer(nombre: number, erreur: Error): boolean {
  // Un refus métier (4xx) ne change pas en réessayant.
  if (erreur instanceof ErreurApi && !erreur.passagere) return false
  return nombre < 2
}

export const clientRequetes = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Assez long pour réafficher hors ligne ce qui a été vu dans la journée.
      gcTime: UNE_JOURNEE,
      networkMode: 'offlineFirst',
      retry: reessayer,
    },
    mutations: {
      networkMode: 'offlineFirst',
      retry: false,
    },
  },
})

const magasinCache = createStore('barachap-cache', 'requetes')

/** Garde les requêtes réussies dans IndexedDB pour les réafficher sans réseau. */
export const persisteur = createAsyncStoragePersister({
  key: 'requetes',
  storage: {
    getItem: (cle) => get<string>(cle, magasinCache).then((valeur) => valeur ?? null),
    setItem: (cle, valeur: string) => set(cle, valeur, magasinCache),
    removeItem: (cle) => del(cle, magasinCache),
  },
})

export const optionsPersistance = {
  queryClient: clientRequetes,
  persister: persisteur,
  maxAge: UNE_JOURNEE,
  // Changer de version efface le cache : les formes de données ont pu changer.
  buster: __VERSION_APPLICATION__,
  dehydrateOptions: {
    // Seulement les réussites, et pas ce qui ne se sérialise pas (photos, sons).
    shouldDehydrateQuery: (requete: { state: { status: string }; meta?: Record<string, unknown> | undefined }) =>
      requete.state.status === 'success' && requete.meta?.persister !== false,
  },
} as const
