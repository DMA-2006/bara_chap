import { createFileRoute } from '@tanstack/react-router'

import { MonCompte } from '@/fonctionnalites/compte/MonCompte'

/** Mon compte : réglages groupés, à la Wave. */
export const Route = createFileRoute('/_connecte/compte/')({
  component: MonCompte,
})
