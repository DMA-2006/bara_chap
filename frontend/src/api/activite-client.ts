/**
 * Tableau de bord du client : GET /moi/activite, partie `client` (demandes et dépenses des
 * 6 derniers mois). `null` quand le compte n'est pas client.
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'

export type ActiviteClient = Schema<'ActiviteClient'>

export const requeteActivite = queryOptions({
  queryKey: ['moi', 'activite'],
  queryFn: () => exiger(api.GET('/api/v1/moi/activite')),
})

const moisCourt = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' })

/** « 2026-12 » → « déc. ». */
export function libelleMois(mois: string): string {
  return moisCourt.format(new Date(`${mois}-01T00:00:00Z`))
}
