import { createFileRoute } from '@tanstack/react-router'

import { Consultations } from '@/fonctionnalites/equipe/administration/Consultations'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/administration/consultations')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: Consultations,
})
