import { createFileRoute } from '@tanstack/react-router'

import { MesPaiements } from '@/fonctionnalites/reparateur/MesPaiements'

export const Route = createFileRoute('/_connecte/reparateur/paiements')({
  component: MesPaiements,
})
