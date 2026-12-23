import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'

import { rafraichirMoi, requeteMoi } from '@/api/moi'

/** Le compte connecté (déjà en cache : la mise en page des comptes connectés l'a chargé). */
export function useMonCompte() {
  return useSuspenseQuery(requeteMoi).data
}

/** Après un changement du compte : relit GET /moi puis les gardes et la coque. */
export function useRafraichirCompte() {
  const clientRequetes = useQueryClient()
  const router = useRouter()
  return async () => {
    await rafraichirMoi(clientRequetes)
    await router.invalidate()
  }
}
