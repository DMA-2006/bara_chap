import { createFileRoute } from '@tanstack/react-router'

import { Aide } from '@/fonctionnalites/compte/Aide'

/** Questions fréquentes. */
export const Route = createFileRoute('/_connecte/compte/aide')({
  component: Aide,
})
