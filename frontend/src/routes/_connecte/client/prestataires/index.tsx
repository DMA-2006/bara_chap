import { createFileRoute } from '@tanstack/react-router'

import type { FiltresAnnuaire } from '@/api/annuaire'
import { AnnuairePrestataires } from '@/fonctionnalites/annuaire/AnnuairePrestataires'
import { lireFiltresAnnuaire } from '@/fonctionnalites/annuaire/filtres-annuaire'

export const Route = createFileRoute('/_connecte/client/prestataires/')({
  // ?q=climatiseur&metier=climatisation&commune=cocody : le retour arrière garde la recherche.
  validateSearch: (search: Record<string, unknown>): FiltresAnnuaire => lireFiltresAnnuaire(search),
  component: PageAnnuaire,
})

function PageAnnuaire() {
  const filtres = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <AnnuairePrestataires
      filtres={filtres}
      surFiltres={(suite) => void navigate({ search: lireFiltresAnnuaire(suite), replace: true })}
    />
  )
}
