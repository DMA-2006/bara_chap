import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Role } from '@/api/types'

export const requeteMoi = queryOptions({
  queryKey: ['moi'],
  queryFn: () => exiger(api.GET('/api/v1/moi')),
  staleTime: 5 * 60_000,
})

export type Espace = '/client' | '/reparateur' | '/equipe'

export function espaceDuRole(role: Role): Espace {
  switch (role) {
    case 'client':
      return '/client'
    case 'reparateur':
      return '/reparateur'
    case 'operateur':
    case 'admin':
      return '/equipe'
  }
}
