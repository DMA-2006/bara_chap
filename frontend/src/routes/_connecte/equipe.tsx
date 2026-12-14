import { createFileRoute, Outlet } from '@tanstack/react-router'

import { exigerRole } from '@/lib/roles'

/** Espace équipe : opérateurs et administrateurs. Les rubriques sont dans le menu de la coque. */
export const Route = createFileRoute('/_connecte/equipe')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['operateur', 'admin']),
  component: Outlet,
})
