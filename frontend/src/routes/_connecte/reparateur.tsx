import { createFileRoute, Outlet } from '@tanstack/react-router'

import { DossierInscription } from '@/fonctionnalites/reparateur/DossierInscription'
import { exigerRole } from '@/lib/roles'

/**
 * Espace réparateur. Tant que le compte n'est pas validé, toutes ses pages montrent le
 * dossier d'inscription : le back refuserait de toute façon consultations et missions.
 */
export const Route = createFileRoute('/_connecte/reparateur')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['reparateur']),
  component: EspaceReparateur,
})

function EspaceReparateur() {
  const { moi } = Route.useRouteContext()
  return moi.reparateur?.statut === 'valide' ? <Outlet /> : <DossierInscription />
}
