import { redirect } from '@tanstack/react-router'

import { espaceDuRole } from '@/api/moi'
import type { Role } from '@/api/types'

/** À appeler dans le beforeLoad d'un espace : renvoie un rôle non admis vers son propre espace. */
export function exigerRole(role: Role, admis: readonly Role[]): void {
  if (!admis.includes(role)) throw redirect({ to: espaceDuRole(role) })
}
