import { createFileRoute } from '@tanstack/react-router'

import { DevenirClient } from '@/fonctionnalites/compte/DevenirClient'

/** Activer la capacité client. */
export const Route = createFileRoute('/_connecte/compte/devenir-client')({
  component: DevenirClient,
})
