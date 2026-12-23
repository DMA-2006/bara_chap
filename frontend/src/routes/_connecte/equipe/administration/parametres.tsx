import { createFileRoute } from '@tanstack/react-router'

import { Parametres } from '@/fonctionnalites/equipe/administration/Parametres'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/administration/parametres')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: Parametres,
})
