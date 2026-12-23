import { createFileRoute } from '@tanstack/react-router'

import { DetailDemande } from '@/fonctionnalites/demandes/DetailDemande'

export const Route = createFileRoute('/_connecte/client/demandes/$demandeId')({
  component: PageDemande,
})

function PageDemande() {
  const { demandeId } = Route.useParams()
  const { moi } = Route.useRouteContext()
  return <DetailDemande key={demandeId} demandeId={demandeId} moi={moi} />
}
