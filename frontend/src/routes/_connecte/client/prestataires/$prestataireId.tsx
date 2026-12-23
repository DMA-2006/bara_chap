import { createFileRoute } from '@tanstack/react-router'

import { ProfilPrestataire } from '@/fonctionnalites/annuaire/ProfilPrestataire'

export const Route = createFileRoute('/_connecte/client/prestataires/$prestataireId')({
  component: PageProfil,
})

function PageProfil() {
  const { prestataireId } = Route.useParams()
  return <ProfilPrestataire key={prestataireId} prestataireId={prestataireId} />
}
