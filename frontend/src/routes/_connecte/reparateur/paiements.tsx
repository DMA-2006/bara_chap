import { createFileRoute } from '@tanstack/react-router'

import { lireRecherchePaiements, type RecherchePaiements } from '@/fonctionnalites/reparateur/adresse-listes'
import { MesPaiements } from '@/fonctionnalites/reparateur/MesPaiements'

export const Route = createFileRoute('/_connecte/reparateur/paiements')({
  // ?onglet=recus&q=BC-2026&page=2 : le retour arrière retrouve le même historique.
  validateSearch: (search: Record<string, unknown>): RecherchePaiements => lireRecherchePaiements(search),
  component: PagePaiements,
})

function PagePaiements() {
  const recherche = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <MesPaiements
      recherche={recherche}
      surRecherche={(suite) => void navigate({ search: lireRecherchePaiements(suite), replace: true })}
    />
  )
}
