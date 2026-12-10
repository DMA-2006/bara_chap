import { createFileRoute } from '@tanstack/react-router'

import { DossierEquipe } from '@/fonctionnalites/equipe/DossierEquipe'

export const Route = createFileRoute('/_connecte/equipe/demandes/$demandeId')({
  component: PageDossier,
})

function PageDossier() {
  const { demandeId } = Route.useParams()
  const { moi } = Route.useRouteContext()
  return <DossierEquipe key={demandeId} demandeId={demandeId} moi={moi} />
}
