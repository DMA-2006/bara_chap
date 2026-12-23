import { createFileRoute } from '@tanstack/react-router'

import { type FiltresDemandes, lireFiltres } from '@/fonctionnalites/demandes/filtres'
import { ListeDemandes } from '@/fonctionnalites/demandes/ListeDemandes'

export const Route = createFileRoute('/_connecte/client/demandes/')({
  // ?q=fuite&etat=toutes&service=plomberie : le retour arrière retrouve la même liste.
  validateSearch: (search: Record<string, unknown>): FiltresDemandes => lireFiltres(search),
  component: PageDemandes,
})

function PageDemandes() {
  const filtres = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <ListeDemandes
      filtres={filtres}
      surFiltres={(suite) => void navigate({ search: lireFiltres(suite), replace: true })}
    />
  )
}
