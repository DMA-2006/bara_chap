import { createFileRoute } from '@tanstack/react-router'

import { lireRechercheFactures, type RechercheFactures } from '@/fonctionnalites/factures/facture'
import { ListeFactures } from '@/fonctionnalites/factures/ListeFactures'

export const Route = createFileRoute('/_connecte/client/factures/')({
  // ?filtre=a_payer&q=F-2026&page=2 : le retour arrière retrouve la même liste.
  validateSearch: (search: Record<string, unknown>): RechercheFactures => lireRechercheFactures(search),
  component: PageFactures,
})

function PageFactures() {
  const recherche = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <ListeFactures
      espace="client"
      recherche={recherche}
      surRecherche={(suite) => void navigate({ search: lireRechercheFactures(suite), replace: true })}
    />
  )
}
