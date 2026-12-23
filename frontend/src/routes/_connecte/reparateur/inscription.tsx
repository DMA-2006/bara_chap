import { createFileRoute } from '@tanstack/react-router'

import { DossierInscription } from '@/fonctionnalites/reparateur/DossierInscription'

/** Le dossier reste consultable après validation (métiers, communes, numéro de paiement). */
export const Route = createFileRoute('/_connecte/reparateur/inscription')({
  component: DossierInscription,
})
