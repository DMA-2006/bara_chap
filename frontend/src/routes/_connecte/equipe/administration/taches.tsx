import { createFileRoute } from '@tanstack/react-router'

import { Taches } from '@/fonctionnalites/equipe/administration/Taches'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/administration/taches')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: Taches,
})
