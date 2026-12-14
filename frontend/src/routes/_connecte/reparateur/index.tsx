import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

import { requeteMoi } from '@/api/moi'
import { TableauReparateur } from '@/fonctionnalites/reparateur/TableauReparateur'

export const Route = createFileRoute('/_connecte/reparateur/')({
  component: PageAccueilReparateur,
})

function PageAccueilReparateur() {
  const { moi: initial } = Route.useRouteContext()
  const { data: moi = initial } = useQuery(requeteMoi)
  return <TableauReparateur moi={moi} />
}
