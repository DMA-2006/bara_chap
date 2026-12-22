import { createFileRoute } from '@tanstack/react-router'

import { Transactions } from '@/fonctionnalites/equipe/tracabilite/Transactions'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/administration/transactions')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: Transactions,
})
