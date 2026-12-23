import { createFileRoute } from '@tanstack/react-router'

import { exigerPageCompte } from '@/lib/roles'

import { MaPositionClient } from '@/fonctionnalites/compte/MaPositionClient'

/** Commune et repère habituels du client, posés sur la carte intégrée. */
export const Route = createFileRoute('/_connecte/compte/position')({
  beforeLoad: ({ context }) => exigerPageCompte(context.moi, 'position'),
  component: MaPositionClient,
})
