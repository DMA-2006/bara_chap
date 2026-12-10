import { createFileRoute } from '@tanstack/react-router'

import { FilReparateur } from '@/fonctionnalites/reparateur/MesMessages'

export const Route = createFileRoute('/_connecte/reparateur/messages/$demandeId')({
  component: PageFil,
})

function PageFil() {
  const { demandeId } = Route.useParams()
  return <FilReparateur key={demandeId} demandeId={demandeId} />
}
