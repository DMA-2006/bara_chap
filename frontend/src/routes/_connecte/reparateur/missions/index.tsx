import { createFileRoute } from '@tanstack/react-router'

import { lireRechercheMissions, type RechercheMissions } from '@/fonctionnalites/reparateur/adresse-listes'
import { MesMissions } from '@/fonctionnalites/reparateur/MesMissions'

export const Route = createFileRoute('/_connecte/reparateur/missions/')({
  // ?filtre=terminees&q=cocody&page=2 : le retour arrière retrouve la même liste.
  validateSearch: (search: Record<string, unknown>): RechercheMissions => lireRechercheMissions(search),
  component: PageMissions,
})

function PageMissions() {
  const recherche = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <MesMissions
      recherche={recherche}
      surRecherche={(suite) => void navigate({ search: lireRechercheMissions(suite), replace: true })}
    />
  )
}
