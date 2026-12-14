import { createFileRoute } from '@tanstack/react-router'

import { EcranRadar } from '@/fonctionnalites/annuaire/radar/EcranRadar'
import { lireRechercheRadar, type RechercheRadar } from '@/fonctionnalites/annuaire/radar/recherche'

export const Route = createFileRoute('/_connecte/client/prestataires/radar')({
  validateSearch: (search: Record<string, unknown>): RechercheRadar => lireRechercheRadar(search),
  component: PageRadar,
})

function PageRadar() {
  const recherche = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <EcranRadar
      recherche={recherche}
      surRecherche={(suite) => void navigate({ search: suite, replace: true })}
      surQuitter={() => void navigate({ to: '/client/prestataires', search: {} })}
    />
  )
}
