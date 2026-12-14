import { createFileRoute } from '@tanstack/react-router'

import { DevenirPrestataire } from '@/fonctionnalites/compte/DevenirPrestataire'

/** Activer la capacité prestataire. */
export const Route = createFileRoute('/_connecte/compte/devenir-prestataire')({
  component: DevenirPrestataire,
})
