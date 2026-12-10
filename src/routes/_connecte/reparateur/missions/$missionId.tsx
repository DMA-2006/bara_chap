import { createFileRoute } from '@tanstack/react-router'

import { MissionChantier } from '@/fonctionnalites/reparateur/MissionChantier'

export const Route = createFileRoute('/_connecte/reparateur/missions/$missionId')({
  component: PageMission,
})

function PageMission() {
  const { missionId } = Route.useParams()
  return <MissionChantier key={missionId} missionId={missionId} />
}
