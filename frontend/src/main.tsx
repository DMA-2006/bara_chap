import './index.css'

import { QueryClientProvider } from '@tanstack/react-query'
import { persistQueryClientRestore, persistQueryClientSubscribe } from '@tanstack/react-query-persist-client'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { ChargementPage } from '@/composants/ui/squelette'
import { clientRequetes, optionsPersistance } from '@/lib/requetes'
import { chargerSession } from '@/lib/session'

import { routeTree } from './routeTree.gen'

const router = createRouter({
  routeTree,
  context: { clientRequetes },
  // Survol (ordinateur) ou toucher (téléphone) d'un lien : le code de l'écran et ses données
  // (`loader` qui amorce TanStack Query) arrivent avant même le relâchement du doigt.
  defaultPreload: 'intent',
  // Les données viennent de TanStack Query : le routeur ne garde pas sa propre copie.
  defaultPreloadStaleTime: 0,
  // Le retour arrière retrouve la position dans la page.
  scrollRestoration: true,
  // Si l'écran suivant tarde (réseau lent), un squelette à sa forme plutôt qu'un écran figé ;
  // affiché au moins 300 ms pour ne pas clignoter.
  defaultPendingComponent: ChargementPage,
  defaultPendingMs: 250,
  defaultPendingMinMs: 300,
  // Fondu entre deux écrans (index.css) ; pas pour un simple changement de filtre ou de page de liste.
  defaultViewTransition: { types: ({ pathChanged }) => (pathChanged ? ['page'] : false) },
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Avant le premier rendu : le jeton et le cache hors ligne doivent être là pour aiguiller.
await chargerSession()
await persistQueryClientRestore(optionsPersistance)
persistQueryClientSubscribe(optionsPersistance)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={clientRequetes}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)

/**
 * La file d'envois hors ligne (Dexie, ~30 ko compressés) n'est pas utile au premier affichage :
 * elle démarre juste après, quand le navigateur souffle.
 */
async function lancerEnvois(): Promise<void> {
  const [{ demarrerEnvois, surEnvoiAbouti }, { CLE_DEMANDES }, { CLE_REPARATEUR }] = await Promise.all([
    import('@/lib/file-envoi'),
    import('@/api/demandes'),
    import('@/api/reparateur'),
  ])
  // Un envoi arrivé change ce que montre le serveur : on relit les demandes.
  surEnvoiAbouti(() => {
    void clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES })
    void clientRequetes.invalidateQueries({ queryKey: CLE_REPARATEUR })
  })
  demarrerEnvois()
}
if ('requestIdleCallback' in window) window.requestIdleCallback(() => void lancerEnvois(), { timeout: 2000 })
else setTimeout(() => void lancerEnvois(), 300)
