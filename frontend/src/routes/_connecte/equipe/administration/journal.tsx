import { createFileRoute } from '@tanstack/react-router'

import { Journal } from '@/fonctionnalites/equipe/tracabilite/Journal'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/administration/journal')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: Journal,
})
