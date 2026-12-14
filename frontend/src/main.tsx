import './index.css'

import { QueryClientProvider } from '@tanstack/react-query'
import { persistQueryClientRestore, persistQueryClientSubscribe } from '@tanstack/react-query-persist-client'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { CLE_DEMANDES } from '@/api/demandes'
import { CLE_REPARATEUR } from '@/api/reparateur'
import { demarrerEnvois, surEnvoiAbouti } from '@/lib/file-envoi'
import { clientRequetes, optionsPersistance } from '@/lib/requetes'
import { chargerSession } from '@/lib/session'

import { routeTree } from './routeTree.gen'

const router = createRouter({
  routeTree,
  context: { clientRequetes },
  defaultPreload: 'intent',
  // Les données viennent de TanStack Query : le routeur ne garde pas sa propre copie.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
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
// Un envoi arrivé change ce que montre le serveur : on relit les demandes.
surEnvoiAbouti(() => {
  void clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES })
  void clientRequetes.invalidateQueries({ queryKey: CLE_REPARATEUR })
})
demarrerEnvois()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={clientRequetes}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
