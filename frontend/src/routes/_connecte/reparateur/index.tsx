import { createFileRoute } from '@tanstack/react-router'

import { TableauReparateur } from '@/fonctionnalites/reparateur/TableauReparateur'

export const Route = createFileRoute('/_connecte/reparateur/')({
  component: PageAccueilReparateur,
})

function PageAccueilReparateur() {
  const { moi } = Route.useRouteContext()
  return <TableauReparateur nom={moi.utilisateur.nom} />
}
