import { createFileRoute } from '@tanstack/react-router'

import { MaPositionClient } from '@/fonctionnalites/compte/MaPositionClient'

/** Commune et repère habituels du client, posés sur la carte intégrée. */
export const Route = createFileRoute('/_connecte/compte/position')({
  component: MaPositionClient,
})
