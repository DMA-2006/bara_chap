/** Outils partagés par les tests des formulaires d'accès. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { vi } from 'vitest'

import { ouvrirSession } from '@/lib/session'

export const UTILISATEUR = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'awa@exemple.ci',
  telephone: '+2250700000000',
  nom: 'Awa Koné',
  role: 'client',
  actif: true,
  cree_le: '2026-12-01T08:00:00Z',
}

/** Affiche un formulaire ; onConnecte garde le jeton, comme la vraie page. */
export function afficher(formulaire: (onConnecte: (jeton: string) => Promise<void>) => ReactNode) {
  const onConnecte = vi.fn(ouvrirSession)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}>{formulaire(onConnecte)}</QueryClientProvider>)
  return { onConnecte, utilisateur: userEvent.setup() }
}
