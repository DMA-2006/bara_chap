import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

import { messageErreur } from '@/api/erreurs'
import { BandeauReseau } from '@/composants/BandeauReseau'
import { InviteMiseAJour } from '@/composants/InviteMiseAJour'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { oublierCompte } from '@/lib/deconnexion'
import { surSessionExpiree } from '@/lib/session'

export interface ContexteRoutes {
  clientRequetes: QueryClient
}

export const Route = createRootRouteWithContext<ContexteRoutes>()({
  component: Racine,
  errorComponent: ({ error, reset }) => (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <Alerte>{messageErreur(error)}</Alerte>
      <Bouton onClick={reset}>Réessayer</Bouton>
    </main>
  ),
  notFoundComponent: () => <main className="p-6">Page introuvable.</main>,
})

function Racine() {
  const router = useRouter()

  useEffect(
    () =>
      surSessionExpiree(() => {
        void oublierCompte().then(() => {
          // L'accueil est public : on y reste. Ailleurs, il faut se reconnecter.
          if (router.state.location.pathname !== '/') void router.navigate({ to: '/connexion' })
        })
      }),
    [router],
  )

  return (
    <>
      <Outlet />
      <BandeauReseau />
      <InviteMiseAJour />
    </>
  )
}
