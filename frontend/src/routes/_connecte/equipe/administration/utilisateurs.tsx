import { createFileRoute } from '@tanstack/react-router'

import { Utilisateurs } from '@/fonctionnalites/equipe/administration/Utilisateurs'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/administration/utilisateurs')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: Utilisateurs,
})
