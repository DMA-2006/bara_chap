import { createFileRoute } from '@tanstack/react-router'

import { FicheReparateur } from '@/fonctionnalites/equipe/reseau/FicheReparateur'

export const Route = createFileRoute('/_connecte/equipe/reparateurs/$reparateurId')({
  component: PageFiche,
})

function PageFiche() {
  const { reparateurId } = Route.useParams()
  const { moi } = Route.useRouteContext()
  return <FicheReparateur key={reparateurId} reparateurId={reparateurId} role={moi.utilisateur.role} />
}
