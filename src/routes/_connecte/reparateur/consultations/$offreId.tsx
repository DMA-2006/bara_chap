import { createFileRoute } from '@tanstack/react-router'

import { ConsultationRecue } from '@/fonctionnalites/reparateur/ConsultationRecue'

export const Route = createFileRoute('/_connecte/reparateur/consultations/$offreId')({
  component: PageConsultation,
})

function PageConsultation() {
  const { offreId } = Route.useParams()
  return <ConsultationRecue key={offreId} offreId={offreId} />
}
