import { liveQuery } from 'dexie'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { baseEnvois, type Envoi } from '@/lib/file-envoi'

function abonnerReseau(rappel: () => void): () => void {
  window.addEventListener('online', rappel)
  window.addEventListener('offline', rappel)
  return () => {
    window.removeEventListener('online', rappel)
    window.removeEventListener('offline', rappel)
  }
}

/** Vrai quand le navigateur se croit connecté (il peut se tromper : réseau sans Internet). */
export function useEnLigne(): boolean {
  return useSyncExternalStore(abonnerReseau, () => navigator.onLine)
}

/** Les envois en attente ou refusés, mis à jour en direct. */
export function useEnvois(): Envoi[] {
  const [envois, setEnvois] = useState<Envoi[]>([])
  useEffect(() => {
    const abonnement = liveQuery(() => baseEnvois.envois.orderBy('cree_le').toArray()).subscribe({
      next: setEnvois,
    })
    return () => abonnement.unsubscribe()
  }, [])
  return envois
}
