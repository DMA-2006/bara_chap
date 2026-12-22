import { createFileRoute } from '@tanstack/react-router'

import { lireRechercheOpportunites, type RechercheOpportunites } from '@/fonctionnalites/reparateur/adresse-listes'
import { Opportunites } from '@/fonctionnalites/reparateur/Opportunites'

export const Route = createFileRoute('/_connecte/reparateur/opportunites')({
  // ?rayon=5&urgences=critique&vue=carte&page=2 : le retour arrière retrouve le même fil.
  validateSearch: (search: Record<string, unknown>): RechercheOpportunites => lireRechercheOpportunites(search),
  component: PageOpportunites,
})

function PageOpportunites() {
  const recherche = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <Opportunites
      recherche={recherche}
      surRecherche={(suite) => void navigate({ search: lireRechercheOpportunites(suite), replace: true })}
    />
  )
}
