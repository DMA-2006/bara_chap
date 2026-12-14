import { createFileRoute, Outlet, useLocation } from '@tanstack/react-router'

import { DossierInscription } from '@/fonctionnalites/reparateur/DossierInscription'
import { exigerRole } from '@/lib/roles'

/** Pages ouvertes avant la validation : tableau de bord (étapes), profil public, numéro de paiement, position. */
const ouverteAvantValidation = (chemin: string) =>
  chemin === '/reparateur' ||
  chemin === '/reparateur/inscription' ||
  chemin === '/reparateur/numero-paiement' ||
  chemin === '/reparateur/position' ||
  chemin === '/reparateur/profil' ||
  chemin.startsWith('/reparateur/profil/')

/**
 * Espace prestataire. Tant que le compte n'est pas validé, ses autres pages montrent le
 * dossier d'inscription : le back refuserait de toute façon opportunités et missions.
 */
export const Route = createFileRoute('/_connecte/reparateur')({
  beforeLoad: ({ context }) => {
    if (!context.moi.est_prestataire) exigerRole(context.moi.utilisateur.role, ['reparateur'])
  },
  component: EspacePrestataire,
})

function EspacePrestataire() {
  const { moi } = Route.useRouteContext()
  const chemin = useLocation({ select: (l) => l.pathname.replace(/\/$/, '') })
  return moi.reparateur?.statut === 'valide' || ouverteAvantValidation(chemin) ? <Outlet /> : <DossierInscription />
}
