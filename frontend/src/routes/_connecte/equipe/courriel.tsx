import { createFileRoute } from '@tanstack/react-router'

import { ReglageCourriel } from '@/fonctionnalites/equipe/courriel/ReglageCourriel'
import { exigerRole } from '@/lib/roles'

/** Réservé à l'administrateur : le back refuse aussi les autres rôles. */
export const Route = createFileRoute('/_connecte/equipe/courriel')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['admin']),
  component: ReglageCourriel,
})
