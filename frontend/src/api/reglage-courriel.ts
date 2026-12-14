import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'

export type ReglageCourriel = Schema<'ReglageCourrielLu'>
export type SaisieReglageCourriel = Schema<'ReglageCourrielSaisie'>

export const CLE_REGLAGE_COURRIEL = ['reglage-courriel'] as const

export const requeteReglageCourriel = queryOptions({
  queryKey: CLE_REGLAGE_COURRIEL,
  queryFn: () => exiger(api.GET('/api/v1/admin/courriel')),
})

export function enregistrerReglage(saisie: SaisieReglageCourriel) {
  return exiger(api.PUT('/api/v1/admin/courriel', { body: saisie }))
}

export function envoyerEssai(destinataire: string) {
  return exiger(api.POST('/api/v1/admin/courriel/test', { body: { destinataire } }))
}
