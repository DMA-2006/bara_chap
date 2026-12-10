/**
 * Espace réparateur : dossier d'inscription, consultations et prix, visites, missions, paiements.
 *
 * Le réparateur travaille sur son téléphone, souvent sur un chantier sans réseau. Les gestes
 * du chantier (photos, démarrer, terminer, travail en plus) et les documents du dossier passent
 * donc par la file d'envoi : le back les reconnaît s'ils arrivent deux fois. Les réponses aux
 * consultations restent en ligne : le prix doit être accepté tout de suite, ou refusé avec
 * une raison (consultation close, montant hors limites).
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'
import { mettreEnFile, traiterFile } from '@/lib/file-envoi'
import { compresserPhoto } from '@/lib/photo'

export type Candidature = Schema<'Candidature'>
export type TypePreuve = Schema<'TypePreuve'>
export type OffreRecue = Schema<'OffreReparateur'>
export type Visite = Schema<'VisiteReparateur'>
export type Mission = Schema<'InterventionReparateur'>
export type EtatMission = Schema<'EtatIntervention'>
export type MesPaiements = Schema<'MesPaiements'>
export type PhaseChantier = 'avant' | 'apres' | 'justificatif'

/** Toutes les lectures de l'espace : relues ensemble après un envoi abouti. */
export const CLE_REPARATEUR = ['activite-reparateur'] as const

// ---------------------------------------------------------------- Libellés

export const TYPES_PREUVE: Readonly<Record<TypePreuve, string>> = {
  diplome: 'Diplôme',
  attestation: 'Attestation de travail',
  realisation: 'Travail déjà réalisé',
}

/** L'état d'une consultation, vu du réparateur. */
export const STATUTS_OFFRE_RECUE: Readonly<Record<OffreRecue['statut'], string>> = {
  sollicitee: 'Prix à donner',
  proposee: 'Prix envoyé',
  declinee: 'Vous avez renoncé',
  retenue: 'Votre prix est retenu',
  refusee: 'Pas retenue cette fois',
}

export const ETATS_MISSION: Readonly<Record<EtatMission, string>> = {
  affectee: 'À faire',
  en_cours: 'En cours',
  preuves_envoyees: 'Terminée, en attente du client',
  validee: 'Validée',
  en_litige: 'En litige',
  annulee: 'Retirée',
}

export const STATUTS_VISITE: Readonly<Record<Visite['statut'], string>> = {
  propose: 'Proposée au client',
  accepte: 'Acceptée par le client',
  planifie: 'Planifiée',
  realise: 'Faite',
  refuse: 'Refusée par le client',
  annule: 'Annulée',
}

/** Missions sur lesquelles il reste quelque chose à faire. */
export const missionActive = (mission: Mission) => mission.etat === 'affectee' || mission.etat === 'en_cours'

// ---------------------------------------------------------------- Lectures

export const requeteCandidature = queryOptions({
  queryKey: [...CLE_REPARATEUR, 'dossier'],
  queryFn: () => exiger(api.GET('/api/v1/moi/inscription')),
})

export const requeteOffresRecues = queryOptions({
  queryKey: [...CLE_REPARATEUR, 'offres'],
  queryFn: () => exiger(api.GET('/api/v1/moi/offres', { params: { query: { limite: 100 } } })),
  refetchInterval: 60_000,
})

export const requeteOffreRecue = (id: string) =>
  queryOptions({
    queryKey: [...CLE_REPARATEUR, 'offres', id],
    queryFn: () => exiger(api.GET('/api/v1/moi/offres/{offre_id}', { params: { path: { offre_id: id } } })),
  })

export const requeteVisites = queryOptions({
  queryKey: [...CLE_REPARATEUR, 'visites'],
  queryFn: () => exiger(api.GET('/api/v1/moi/diagnostics', { params: { query: { limite: 100 } } })),
  refetchInterval: 60_000,
})

export const requeteMissions = queryOptions({
  queryKey: [...CLE_REPARATEUR, 'missions'],
  queryFn: () => exiger(api.GET('/api/v1/moi/interventions', { params: { query: { limite: 100 } } })),
  refetchInterval: 60_000,
})

export const requeteMission = (id: string) =>
  queryOptions({
    queryKey: [...CLE_REPARATEUR, 'missions', id],
    queryFn: () =>
      exiger(api.GET('/api/v1/moi/interventions/{intervention_id}', { params: { path: { intervention_id: id } } })),
  })

export const requetePaiements = queryOptions({
  queryKey: [...CLE_REPARATEUR, 'paiements'],
  queryFn: () => exiger(api.GET('/api/v1/moi/paiements')),
})

export const requeteFils = queryOptions({
  queryKey: [...CLE_REPARATEUR, 'fils'],
  queryFn: () => exiger(api.GET('/api/v1/moi/fils')),
  refetchInterval: 60_000,
})

// ---------------------------------------------------------------- Dossier d'inscription

export function corrigerDossier(changements: Schema<'CandidatureModification'>) {
  return exiger(api.PATCH('/api/v1/moi/inscription', { body: changements }))
}

/** Photo du visage ou pièce d'identité : remplace la précédente. */
export async function envoyerDocument(document: 'photo' | 'piece-identite', fichier: File): Promise<void> {
  const photo = await compresserPhoto(fichier)
  await mettreEnFile({
    methode: 'PUT',
    chemin: `/api/v1/moi/inscription/${document}`,
    corps: { type: 'formulaire', champs: {}, fichier: { champ: 'fichier', blob: photo, nom: photo.name } },
    libelle: document === 'photo' ? 'Photo du visage' : 'Pièce d’identité',
    nature: 'document',
  })
  void traiterFile()
}

export async function ajouterPreuve(type: TypePreuve, fichier: File): Promise<void> {
  const photo = await compresserPhoto(fichier)
  await mettreEnFile({
    chemin: '/api/v1/moi/inscription/preuves',
    corps: { type: 'formulaire', champs: { type }, fichier: { champ: 'fichier', blob: photo, nom: photo.name } },
    libelle: TYPES_PREUVE[type],
    nature: 'document',
  })
  void traiterFile()
}

export function retirerPreuve(preuveId: string) {
  return exiger(
    api.POST('/api/v1/moi/inscription/preuves/{preuve_id}/retirer', { params: { path: { preuve_id: preuveId } } }),
  )
}

export function envoyerDossier() {
  return exiger(api.POST('/api/v1/moi/inscription/envoyer'))
}

// ---------------------------------------------------------------- Consultations et visites

export function proposerPrix(offreId: string, prix: Schema<'PrixPropose'>) {
  return exiger(api.PUT('/api/v1/moi/offres/{offre_id}/prix', { params: { path: { offre_id: offreId } }, body: prix }))
}

export function declinerOffre(offreId: string) {
  return exiger(api.POST('/api/v1/moi/offres/{offre_id}/decliner', { params: { path: { offre_id: offreId } } }))
}

export function realiserVisite(visiteId: string) {
  return exiger(
    api.POST('/api/v1/moi/diagnostics/{diagnostic_id}/realiser', { params: { path: { diagnostic_id: visiteId } } }),
  )
}

// ---------------------------------------------------------------- Chantier (file d'envoi)

const LIBELLES_PHASE: Readonly<Record<PhaseChantier, string>> = {
  avant: 'Photo avant travaux',
  apres: 'Photo après travaux',
  justificatif: 'Reçu de matériaux',
}

export async function envoyerPhotosChantier(mission: Mission, phase: PhaseChantier, photos: File[]): Promise<void> {
  for (const fichier of photos) {
    const photo = await compresserPhoto(fichier)
    await mettreEnFile({
      chemin: `/api/v1/moi/interventions/${mission.id}/photos`,
      corps: { type: 'formulaire', champs: { phase }, fichier: { champ: 'fichier', blob: photo, nom: photo.name } },
      libelle: LIBELLES_PHASE[phase],
      nature: 'photo_chantier',
      demande_id: mission.demande_id,
    })
  }
  void traiterFile()
}

/**
 * Démarrer ou terminer : part après les photos mises en file avant lui (la file garde
 * l'ordre), et le back ignore un second envoi du même geste.
 */
export async function franchirEtape(mission: Mission, etape: 'demarrer' | 'terminer'): Promise<void> {
  await mettreEnFile({
    chemin: `/api/v1/moi/interventions/${mission.id}/${etape}`,
    corps: { type: 'json', donnees: {} },
    libelle: etape === 'demarrer' ? 'Début des travaux' : 'Fin des travaux',
    nature: 'etape',
    demande_id: mission.demande_id,
    sansCle: true,
  })
  void traiterFile()
}

export async function signalerComplement(mission: Mission, complement: Schema<'ComplementSaisie'>): Promise<void> {
  await mettreEnFile({
    chemin: `/api/v1/moi/interventions/${mission.id}/complement`,
    corps: { type: 'json', donnees: complement },
    libelle: 'Travail en plus',
    nature: 'etape',
    demande_id: mission.demande_id,
    sansCle: true,
  })
  void traiterFile()
}

export function signalerLitige(missionId: string, motif: string) {
  return exiger(
    api.POST('/api/v1/moi/interventions/{intervention_id}/litige', {
      params: { path: { intervention_id: missionId } },
      body: { motif },
    }),
  )
}
