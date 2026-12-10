import { createFileRoute, Outlet } from '@tanstack/react-router'

import { exigerRole } from '@/lib/roles'

/** Espace client : réservé au rôle client, contient ses pages. */
export const Route = createFileRoute('/_connecte/client')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['client']),
  component: Outlet,
})
