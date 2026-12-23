import { createFileRoute } from '@tanstack/react-router'

import { exigerPageCompte } from '@/lib/roles'

import { DevenirPrestataire } from '@/fonctionnalites/compte/DevenirPrestataire'

/** Activer la capacité prestataire. */
export const Route = createFileRoute('/_connecte/compte/devenir-prestataire')({
  beforeLoad: ({ context }) => exigerPageCompte(context.moi, 'devenir-prestataire'),
  component: DevenirPrestataire,
})
