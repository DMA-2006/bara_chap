import { createFileRoute } from '@tanstack/react-router'

import { METIERS } from '@/api/demandes'
import { ONGLETS_RESEAU } from '@/api/reseau-reparateurs'
import { ecrireListe, lireListe, lireTexte } from '@/fonctionnalites/equipe/filtres'
import { ListeReparateurs, type RechercheReseau } from '@/fonctionnalites/equipe/reseau/ListeReparateurs'
import { COMMUNES } from '@/lib/validation'

export const Route = createFileRoute('/_connecte/equipe/reparateurs/')({
  validateSearch: (search: Record<string, unknown>): RechercheReseau => {
    const onglet = ONGLETS_RESEAU.find((o) => o.statut === search.statut)
    const q = lireTexte(search.q)
    const metier = ecrireListe(lireListe(search.metier, METIERS))
    const commune = ecrireListe(lireListe(search.commune, COMMUNES))
    return {
      ...(onglet ? { statut: onglet.statut } : {}),
      ...(q ? { q } : {}),
      ...(metier ? { metier } : {}),
      ...(commune ? { commune } : {}),
    }
  },
  component: PageReseau,
})

function PageReseau() {
  return <ListeReparateurs recherche={Route.useSearch()} />
}
