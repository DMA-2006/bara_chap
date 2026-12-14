import { createFileRoute } from '@tanstack/react-router'

import { Opportunites } from '@/fonctionnalites/reparateur/Opportunites'

export const Route = createFileRoute('/_connecte/reparateur/opportunites')({
  component: Opportunites,
})
