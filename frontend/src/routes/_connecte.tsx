import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'

import { requeteMoi } from '@/api/moi'
import { Coque } from '@/composants/coque/Coque'
import { jetonCourant } from '@/lib/session'

/** Mise en page des écrans réservés aux comptes connectés. */
export const Route = createFileRoute('/_connecte')({
  beforeLoad: async ({ context }) => {
    if (!jetonCourant()) throw redirect({ to: '/connexion' })
    const moi = await context.clientRequetes.ensureQueryData(requeteMoi)
    return { moi }
  },
  component: MiseEnPage,
})

function MiseEnPage() {
  const { moi: initial } = Route.useRouteContext()
  const { data: moi = initial } = useQuery(requeteMoi)
  return (
    <Coque moi={moi}>
      <Outlet />
    </Coque>
  )
}
