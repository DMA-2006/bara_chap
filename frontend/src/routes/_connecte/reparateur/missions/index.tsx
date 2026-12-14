import { createFileRoute } from '@tanstack/react-router'

import { MesMissions } from '@/fonctionnalites/reparateur/MesMissions'

export const Route = createFileRoute('/_connecte/reparateur/missions/')({
  component: MesMissions,
})
