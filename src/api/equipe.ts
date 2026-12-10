/**
 * Espace équipe (opérateurs et administrateurs) : du dossier reçu au devis envoyé.
 *
 * Ces actions se font en ligne, sur ordinateur : pas de file d'envoi. Le devis n'a pas de
 * `cle_envoi` côté back ; le bouton se désactive pendant l'envoi pour éviter un double clic.
 */
import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import { CLE_DEMANDES, type Metier, type Statut } from '@/api/demandes'
import type { Commune, Schema } from '@/api/types'

export type DemandeInterne = Schema<'DemandeInterne'>
export type Offre = Schema<'OffreInterne'>
export type Devis = Schema<'DevisInterne'>
export type Simulation = Schema<'Simulation'>
export type Reparateur = Schema<'ReparateurInterne'>
export type StatutOffre = Schema<'StatutOffre'>
export type StatutDevis = Schema<'StatutDevis'>

// ---------------------------------------------------------------- Libellés

export const STATUTS_OFFRE: Readonly<Record<StatutOffre, string>> = {
  sollicitee: 'Prix attendu',
  proposee: 'Prix reçu',
  declinee: 'A renoncé',
  retenue: 'Retenue pour le devis',
  refusee: 'Écartée',
}

export const STATUTS_DEVIS: Readonly<Record<StatutDevis, string>> = {
  envoye: 'Envoyé, en attente du client',
  accepte: 'Accepté',
  refuse: 'Refusé',
  expire: 'Expiré',
  annule: 'Annulé',
  retire: 'Retiré',
}

/** Onglets de la file de travail, dans l'ordre où le dossier avance. */
export const FILES_DE_TRAVAIL: readonly { cle: string; libelle: string; statut?: Statut }[] = [
  { cle: 'nouvelles', libelle: 'À prendre en charge', statut: 'NOUVELLE' },
  { cle: 'etude', libelle: 'En étude', statut: 'EN_QUALIFICATION' },
  { cle: 'devis', libelle: 'Devis envoyé', statut: 'DEVIS_ENVOYE' },
  { cle: 'refus', libelle: 'Devis refusé', statut: 'DEVIS_REFUSE' },
  { cle: 'toutes', libelle: 'Toutes' },
]

// ---------------------------------------------------------------- Lectures

export const requeteFile = (statut: Statut | undefined) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, 'file', statut ?? 'toutes'],
    queryFn: () =>
      exiger(api.GET('/api/v1/demandes', { params: { query: { statut, limite: 100 } } })) as Promise<DemandeInterne[]>,
    refetchInterval: 30_000,
  })

export const requeteDemandeInterne = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id],
    queryFn: () =>
      exiger(
        api.GET('/api/v1/demandes/{demande_id}', { params: { path: { demande_id: id } } }),
      ) as Promise<DemandeInterne>,
  })

export const requeteOffres = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id, 'offres'],
    queryFn: () => exiger(api.GET('/api/v1/demandes/{demande_id}/offres', { params: { path: { demande_id: id } } })),
    // Les réparateurs répondent depuis leur téléphone : on relit tant que l'écran est ouvert.
    refetchInterval: 20_000,
  })

export const requeteDevis = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id, 'devis'],
    queryFn: () =>
      exiger(api.GET('/api/v1/demandes/{demande_id}/devis', { params: { path: { demande_id: id } } })) as Promise<
        Devis[]
      >,
  })

export const requeteSimulation = (demandeId: string, offreId: string, prixClient: number | undefined) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, demandeId, 'simulation', offreId, prixClient ?? null],
    queryFn: () =>
      exiger(
        api.GET('/api/v1/demandes/{demande_id}/devis/simulation', {
          params: { path: { demande_id: demandeId }, query: { offre_id: offreId, prix_client: prixClient } },
        }),
      ),
    // Les chiffres précédents restent affichés pendant le calcul suivant.
    placeholderData: keepPreviousData,
    staleTime: 0,
  })

/** Réparateurs validés du métier ; ceux de la commune d'abord. */
export const requeteReparateurs = (metier: Metier) =>
  queryOptions({
    queryKey: ['reparateurs', 'valides', metier],
    queryFn: () =>
      exiger(api.GET('/api/v1/reparateurs', { params: { query: { statut: 'valide', metier, limite: 100 } } })),
  })

export function trierParProximite(reparateurs: Reparateur[], commune: Commune): Reparateur[] {
  return [...reparateurs]
    .filter((reparateur) => reparateur.actif)
    .sort((a, b) => Number(b.communes.includes(commune)) - Number(a.communes.includes(commune)))
}

// ---------------------------------------------------------------- Actions

const chemin = (demande_id: string) => ({ params: { path: { demande_id } } })

export function prendreEnCharge(demandeId: string) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/prendre-en-charge', chemin(demandeId)))
}

export function consulter(demandeId: string, consultation: Schema<'Consultation'>) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/offres', { ...chemin(demandeId), body: consultation }))
}

export function ecarterOffre(demandeId: string, offreId: string) {
  return exiger(
    api.POST('/api/v1/demandes/{demande_id}/offres/{offre_id}/refuser', {
      params: { path: { demande_id: demandeId, offre_id: offreId } },
    }),
  )
}

export function envoyerDevis(demandeId: string, devis: Schema<'DevisCreation'>) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/devis', { ...chemin(demandeId), body: devis }))
}

export function retirerDevis(demandeId: string, devisId: string, motif: string) {
  return exiger(
    api.POST('/api/v1/demandes/{demande_id}/devis/{devis_id}/retirer', {
      params: { path: { demande_id: demandeId, devis_id: devisId } },
      body: { motif },
    }),
  )
}

export function relancer(demandeId: string) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/relancer', chemin(demandeId)))
}

/** Taux en pour mille (convention du back) vers un pourcentage lisible. */
export function pourcentage(pourMille: number): string {
  return `${(pourMille / 10).toLocaleString('fr-CI', { maximumFractionDigits: 1 })} %`
}

// ---------------------------------------------------------------- Acompte et affectation

export type Intervention = Schema<'InterventionInterne'>
export type PaiementInterne = Schema<'PaiementInterne'>

export const requeteInterventions = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id, 'interventions'],
    queryFn: () =>
      exiger(api.GET('/api/v1/demandes/{demande_id}/interventions', { params: { path: { demande_id: id } } })),
  })

export const requetePaiements = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id, 'paiements'],
    queryFn: async () =>
      (await exiger(
        api.GET('/api/v1/demandes/{demande_id}/paiements', { params: { path: { demande_id: id } } }),
      )) as PaiementInterne[],
  })

export const requeteReparateur = (id: string) =>
  queryOptions({
    queryKey: ['reparateurs', id],
    queryFn: () => exiger(api.GET('/api/v1/reparateurs/{reparateur_id}', { params: { path: { reparateur_id: id } } })),
  })

/**
 * Ce que le client a versé et qui compte encore : acomptes et soldes, moins les remboursements.
 * Les paiements au réparateur (matériaux, main-d'œuvre) sont une autre caisse.
 */
export function verseParLeClient(paiements: PaiementInterne[]): number {
  return paiements
    .filter((p) => p.statut === 'confirme')
    .reduce((somme, p) => {
      if (p.objet === 'acompte' || p.objet === 'solde') return somme + p.montant
      if (p.objet === 'remboursement') return somme - p.montant
      return somme
    }, 0)
}

/** Saisie d'un versement déjà reçu (réservée à l'administrateur). La référence évite un doublon. */
export function enregistrerPaiement(demandeId: string, paiement: Schema<'PaiementSaisie'>) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/paiements', { ...chemin(demandeId), body: paiement }))
}

export function annulerPaiement(demandeId: string, paiementId: string, motif: string) {
  return exiger(
    api.POST('/api/v1/demandes/{demande_id}/paiements/{paiement_id}/annuler', {
      params: { path: { demande_id: demandeId, paiement_id: paiementId } },
      body: { motif },
    }),
  )
}

export function affecter(demandeId: string, affectation: Schema<'Affectation'>) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/affecter', { ...chemin(demandeId), body: affectation }))
}

export function changerCreneau(demandeId: string, creneau: Schema<'Creneau'>) {
  return exiger(api.PUT('/api/v1/demandes/{demande_id}/creneau', { ...chemin(demandeId), body: creneau }))
}

export function desaffecter(demandeId: string, motif: string) {
  return exiger(api.POST('/api/v1/demandes/{demande_id}/desaffecter', { ...chemin(demandeId), body: { motif } }))
}

/** Photo du visage d'un réparateur (administrateur) : le client la voit avant sa venue. */
export function envoyerPhotoReparateur(reparateurId: string, photo: File) {
  return exiger(
    api.PUT('/api/v1/admin/reparateurs/{reparateur_id}/photo', {
      params: { path: { reparateur_id: reparateurId } },
      body: { fichier: photo as unknown as string },
      bodySerializer: () => {
        const formulaire = new FormData()
        formulaire.append('fichier', photo, photo.name)
        return formulaire
      },
    }),
  )
}
