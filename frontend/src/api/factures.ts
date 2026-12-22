/**
 * Factures : une par demande, émise par un administrateur une fois le travail validé
 * (`POST /demandes/{id}/facture`, sans effet si elle existe déjà). Le client lit celles de son
 * entreprise, l'équipe les lit toutes. Une facture ne se modifie jamais ; seul son statut
 * change, lu dans les dates (payée, à payer, en retard).
 */
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import { CLE_DEMANDES, type Statut } from '@/api/demandes'
import { ErreurApi } from '@/api/erreurs'
import type { Schema } from '@/api/types'
import type { TonPastille } from '@/composants/ui/pastille'
import { formaterFcfa } from '@/lib/formats'

export type Facture = Schema<'FactureLue'>
export type StatutFacture = Schema<'StatutFacture'>

export const STATUTS_FACTURE: Readonly<Record<StatutFacture, { libelle: string; ton: TonPastille }>> = {
  emise: { libelle: 'À payer', ton: 'attention' },
  en_retard: { libelle: 'En retard', ton: 'erreur' },
  payee: { libelle: 'Payée', ton: 'succes' },
}

/** Une facture existe (ou peut exister) à partir de ces statuts de demande. */
export const STATUTS_FACTURABLES: ReadonlySet<Statut> = new Set(['VALIDEE', 'FACTUREE', 'CLOTUREE'])

/** La facture d'une demande, ou `null` si elle n'est pas encore émise. */
export const requeteFacture = (demandeId: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, demandeId, 'facture'],
    queryFn: async (): Promise<Facture | null> => {
      try {
        return await exiger(
          api.GET('/api/v1/demandes/{demande_id}/facture', { params: { path: { demande_id: demandeId } } }),
        )
      } catch (erreur) {
        if (erreur instanceof ErreurApi && erreur.statut === 404) return null
        throw erreur
      }
    },
  })

/** Le serveur rend au plus 100 factures par appel : la suite est demandée au besoin. */
export const PAR_APPEL = 100

export const requeteFactures = infiniteQueryOptions({
  queryKey: ['factures'],
  queryFn: ({ pageParam }) =>
    exiger(api.GET('/api/v1/factures', { params: { query: { limite: PAR_APPEL, decalage: pageParam } } })),
  initialPageParam: 0,
  getNextPageParam: (derniere, pages) => (derniere.length < PAR_APPEL ? undefined : pages.length * PAR_APPEL),
})

/** Émet la facture d'un travail validé ; renvoie l'existante si elle est déjà émise. */
export function emettreFacture(demandeId: string) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/facture', { params: { path: { demande_id: demandeId } } }))
}

// ---------------------------------------------------------------- Partage

/** L'adresse de la facture dans l'application, telle que le client l'ouvre. */
export function lienFacture(demandeId: string, origine: string = window.location.origin): string {
  return `${origine}/client/factures/${demandeId}`
}

/** Le message qui accompagne le lien : numéro, montant, ce qui reste à payer. */
export function messageFacture(facture: Facture): string {
  const reste = facture.statut === 'payee' ? 'Payée, merci.' : `Reste à payer : ${formaterFcfa(facture.reste_a_payer)}.`
  return `Facture BARA’CHAP ${facture.numero} (${facture.reference}) : ${formaterFcfa(facture.montant)}. ${reste}`
}

/** Lien WhatsApp « choisir un contact », message et lien de la facture déjà écrits. */
export function lienWhatsApp(facture: Facture, lien: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${messageFacture(facture)}\n${lien}`)}`
}

export type IssuePartage = 'partage' | 'copie' | 'annule' | 'impossible'

/**
 * Partage natif (téléphone) si possible, sinon copie du lien. Le partage annulé par la
 * personne n'est pas une erreur.
 */
export async function partagerFacture(facture: Facture, lien: string): Promise<IssuePartage> {
  const donnees = { title: `Facture ${facture.numero}`, text: messageFacture(facture), url: lien }
  if (typeof navigator.share === 'function' && (navigator.canShare?.(donnees) ?? true)) {
    try {
      await navigator.share(donnees)
      return 'partage'
    } catch (erreur) {
      if (erreur instanceof DOMException && erreur.name === 'AbortError') return 'annule'
    }
  }
  try {
    await navigator.clipboard.writeText(lien)
    return 'copie'
  } catch {
    return 'impossible'
  }
}
