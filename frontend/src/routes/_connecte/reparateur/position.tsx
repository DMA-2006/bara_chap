import { createFileRoute } from '@tanstack/react-router'

import { MaPosition } from '@/fonctionnalites/reparateur/MaPosition'

export const Route = createFileRoute('/_connecte/reparateur/position')({
  component: MaPosition,
})
