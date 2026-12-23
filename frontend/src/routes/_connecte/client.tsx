import { createFileRoute, Outlet } from '@tanstack/react-router'

import { exigerCapacite } from '@/lib/roles'

/** Espace client : réservé aux comptes qui publient des besoins (« les deux » compris). */
export const Route = createFileRoute('/_connecte/client')({
  beforeLoad: ({ context }) => exigerCapacite(context.moi, 'client'),
  component: Outlet,
})
