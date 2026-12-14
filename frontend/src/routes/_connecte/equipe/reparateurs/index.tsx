import { createFileRoute } from '@tanstack/react-router'

import { ONGLETS_RESEAU, type StatutReparateur } from '@/api/reseau-reparateurs'
import { ListeReparateurs } from '@/fonctionnalites/equipe/reseau/ListeReparateurs'

export const Route = createFileRoute('/_connecte/equipe/reparateurs/')({
  validateSearch: (search: Record<string, unknown>): { statut?: StatutReparateur } => {
    const onglet = ONGLETS_RESEAU.find((o) => o.statut === search.statut)
    return onglet ? { statut: onglet.statut } : {}
  },
  component: PageReseau,
})

function PageReseau() {
  const { statut = 'a_examiner' } = Route.useSearch()
  return <ListeReparateurs statut={statut} />
}
