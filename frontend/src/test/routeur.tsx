/** Affiche un écran qui contient des liens : il lui faut un routeur. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'

export async function afficherAvecRouteur(ecran: ReactNode) {
  const racine = createRootRoute({ component: Outlet })
  const page = createRoute({ getParentRoute: () => racine, path: '/', component: () => ecran })
  const routeur = createRouter({
    routeTree: racine.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await routeur.load()
  const clientRequetes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={clientRequetes}>
      <RouterProvider router={routeur} />
    </QueryClientProvider>,
  )
}
