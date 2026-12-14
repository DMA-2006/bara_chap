import { createFileRoute } from '@tanstack/react-router'

import { AccueilClient } from '@/fonctionnalites/demandes/AccueilClient'

export const Route = createFileRoute('/_connecte/client/')({
  component: PageAccueilClient,
})

function PageAccueilClient() {
  const { moi } = Route.useRouteContext()
  return <AccueilClient moi={moi} />
}
