/** Requêtes média suivies en direct : `useMedia(GRAND_ECRAN)`, `useMedia(MOUVEMENT_REDUIT)`. */
import { useCallback, useSyncExternalStore } from 'react'

/** Le point de rupture `lg` de Tailwind : la carte se pose alors à côté de la liste. */
export const GRAND_ECRAN = '(min-width: 64rem)'
export const MOUVEMENT_REDUIT = '(prefers-reduced-motion: reduce)'

export function useMedia(requete: string): boolean {
  const sAbonner = useCallback(
    (rappel: () => void) => {
      const media = window.matchMedia?.(requete)
      media?.addEventListener('change', rappel)
      return () => media?.removeEventListener('change', rappel)
    },
    [requete],
  )
  return useSyncExternalStore(sAbonner, () => window.matchMedia?.(requete).matches ?? false)
}
