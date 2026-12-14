/**
 * Devis vus par le client : les lire, les accepter ou les refuser, suivre l'acompte.
 *
 * Accepter et refuser partent en ligne, pas par la file d'envoi : le client doit savoir tout
 * de suite si sa réponse est prise (un devis peut avoir expiré, ou dépasser le plafond de
 * son entreprise). Le back ignore une même réponse reçue deux fois.
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import { CLE_DEMANDES, type Statut } from '@/api/demandes'
import type { Schema } from '@/api/types'

export type DevisClient = Schema<'DevisClient'>
export type PaiementClient = Schema<'PaiementClient'>

export const requeteDevisClient = (demandeId: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, demandeId, 'devis'],
    queryFn: async () =>
      (await exiger(
        api.GET('/api/v1/demandes/{demande_id}/devis', { params: { path: { demande_id: demandeId } } }),
      )) as DevisClient[],
  })

export const requetePaiementsClient = (demandeId: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, demandeId, 'paiements'],
    queryFn: async () =>
      (await exiger(
        api.GET('/api/v1/demandes/{demande_id}/paiements', { params: { path: { demande_id: demandeId } } }),
      )) as PaiementClient[],
  })

/** `codeSecret` : exigé par le back seulement si le compte en a un (`MonCompte.a_code_secret`). */
export function accepterDevis(demandeId: string, devisId: string, codeSecret?: string) {
  return exiger(
    api.POST('/api/v1/demandes/{demande_id}/devis/{devis_id}/accepter', {
      params: { path: { demande_id: demandeId, devis_id: devisId } },
      body: codeSecret ? { code_secret: codeSecret } : null,
    }),
  )
}

export function refuserDevis(demandeId: string, devisId: string, motif: string) {
  return exiger(
    api.POST('/api/v1/demandes/{demande_id}/devis/{devis_id}/refuser', {
      params: { path: { demande_id: demandeId, devis_id: devisId } },
      body: motif ? { motif } : null,
    }),
  )
}

/** Somme reçue par BARA'CHAP pour cette demande (acomptes et soldes, hors remboursements). */
export function sommeVersee(paiements: PaiementClient[]): number {
  return paiements
    .filter((p) => p.objet === 'acompte' || p.objet === 'solde')
    .reduce((somme, p) => somme + p.montant, 0)
}

/**
 * Accepté mais acompte pas encore reçu : le back laisse la demande en « devis envoyé » (et ne
 * donne la date d'accord qu'au personnel). Pour le client, c'est déjà « devis accepté ».
 */
export function statutAffiche(statut: Statut, devis: DevisClient[]): Statut {
  const accepte =
    statut === 'DEVIS_ENVOYE' && !devis.some((d) => d.statut === 'envoye') && devis.some((d) => d.statut === 'accepte')
  return accepte ? 'ACCEPTEE' : statut
}
