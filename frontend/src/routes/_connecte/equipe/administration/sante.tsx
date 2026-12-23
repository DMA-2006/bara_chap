import { createFileRoute } from '@tanstack/react-router'

import { Sante } from '@/fonctionnalites/equipe/tracabilite/Sante'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/administration/sante')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: Sante,
})
