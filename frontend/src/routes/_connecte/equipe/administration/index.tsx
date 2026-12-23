import { createFileRoute } from '@tanstack/react-router'

import { Administration } from '@/fonctionnalites/equipe/administration/Administration'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/administration/')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: Administration,
})
