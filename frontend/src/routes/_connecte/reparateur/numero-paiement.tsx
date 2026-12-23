import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

import { requeteMoi } from '@/api/moi'
import { NumeroPaiement } from '@/fonctionnalites/reparateur/NumeroPaiement'

export const Route = createFileRoute('/_connecte/reparateur/numero-paiement')({
  component: PageNumeroPaiement,
})

function PageNumeroPaiement() {
  const { moi: initial } = Route.useRouteContext()
  const { data: moi = initial } = useQuery(requeteMoi)
  return <NumeroPaiement moi={moi} />
}
