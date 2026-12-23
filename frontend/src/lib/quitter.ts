import { useRouter } from '@tanstack/react-router'

import { deconnecter } from '@/lib/deconnexion'
import { useEnvois } from '@/lib/reseau'

/** Se déconnecter, après avoir prévenu si des envois attendent encore le réseau. */
export function useQuitter() {
  const router = useRouter()
  const enAttente = useEnvois().filter((envoi) => envoi.etat === 'en_attente').length
  return async () => {
    if (
      enAttente > 0 &&
      !window.confirm(`${enAttente} envoi(s) n'ont pas encore abouti et seront perdus. Se déconnecter quand même ?`)
    ) {
      return
    }
    await deconnecter()
    await router.navigate({ to: '/' })
  }
}
