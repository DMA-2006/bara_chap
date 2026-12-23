import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet, useRouter } from '@tanstack/react-router'
import { lazy, type ReactNode, Suspense, useEffect } from 'react'

import { messageErreur } from '@/api/erreurs'
import { InviteMiseAJour } from '@/composants/InviteMiseAJour'
import { Alerte } from '@/composants/ui/alerte'
import { MarqueLogo } from '@/composants/Logo'
import { Bouton } from '@/composants/ui/bouton'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { surSessionExpiree } from '@/lib/session'
import { cn } from '@/lib/utils'

// Le bandeau réseau lit la file d'envois (Dexie) : chargé après le premier affichage.
const BandeauReseau = lazy(() => import('@/composants/BandeauReseau').then((m) => ({ default: m.BandeauReseau })))

export interface ContexteRoutes {
  clientRequetes: QueryClient
}

export const Route = createRootRouteWithContext<ContexteRoutes>()({
  component: Racine,
  errorComponent: ({ error, reset }) => (
    <EcranMessage titre="Quelque chose s’est mal passé">
      <Alerte>{messageErreur(error)}</Alerte>
      <Bouton onClick={reset} className="w-full">
        Réessayer
      </Bouton>
    </EcranMessage>
  ),
  notFoundComponent: () => (
    <EcranMessage titre="Page introuvable">
      <p className="text-muted-foreground">Cette adresse ne mène nulle part. Revenons à l’accueil.</p>
      <Link to="/" className={cn(variantesBouton(), 'w-full')}>
        Retour à l’accueil
      </Link>
    </EcranMessage>
  ),
})

function EcranMessage({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-5">
      <div className="w-full max-w-sm space-y-5 rounded-[2rem] bg-card p-7 text-center shadow-carte">
        <span className="mx-auto flex size-20 items-center justify-center rounded-full bg-primary-doux">
          <MarqueLogo className="size-14" />
        </span>
        <h1 className="text-2xl font-extrabold">{titre}</h1>
        {children}
      </div>
    </main>
  )
}

function Racine() {
  const router = useRouter()

  useEffect(
    () =>
      surSessionExpiree(() => {
        void import('@/lib/deconnexion')
          .then(({ oublierCompte }) => oublierCompte())
          .then(() => {
            // L'accueil est public : on y reste. Ailleurs, il faut se reconnecter.
            if (router.state.location.pathname !== '/') void router.navigate({ to: '/connexion' })
          })
      }),
    [router],
  )

  return (
    <>
      <Outlet />
      <Suspense fallback={null}>
        <BandeauReseau />
      </Suspense>
      <InviteMiseAJour />
    </>
  )
}
