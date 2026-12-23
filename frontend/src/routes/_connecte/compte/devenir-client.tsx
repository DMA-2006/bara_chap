import { createFileRoute } from '@tanstack/react-router'

import { exigerPageCompte } from '@/lib/roles'

import { DevenirClient } from '@/fonctionnalites/compte/DevenirClient'

/** Activer la capacité client. */
export const Route = createFileRoute('/_connecte/compte/devenir-client')({
  beforeLoad: ({ context }) => exigerPageCompte(context.moi, 'devenir-client'),
  component: DevenirClient,
})
