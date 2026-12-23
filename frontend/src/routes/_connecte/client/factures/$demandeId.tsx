import { createFileRoute } from '@tanstack/react-router'

import { PageFacture } from '@/fonctionnalites/factures/PageFacture'

export const Route = createFileRoute('/_connecte/client/factures/$demandeId')({
  component: PageFactureDemande,
})

function PageFactureDemande() {
  const { demandeId } = Route.useParams()
  return <PageFacture key={demandeId} demandeId={demandeId} espace="client" />
}
