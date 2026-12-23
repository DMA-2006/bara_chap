/**
 * Demandes du client : lecture (TanStack Query) et écriture (file d'envoi hors ligne).
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'
import { MARQUE_PARENT, mettreEnFile, traiterFile } from '@/lib/file-envoi'

export type Demande = Schema<'DemandeClient'>
export type Metier = Schema<'Metier'>
export type Urgence = Schema<'Urgence'>
export type Statut = Schema<'Statut'>
export type Piece = Schema<'PieceLue'>
export type Message = Schema<'MessageLu'>
export type Lieu = Schema<'Localisation'>

// ---------------------------------------------------------------- Libellés

/** Les services proposés, dans l'ordre d'affichage. Le type oblige à suivre la liste du back. */
export const METIERS: Readonly<Record<Metier, string>> = {
  plomberie: 'Plomberie',
  electricite: 'Électricité',
  climatisation: 'Climatisation',
  menuiserie: 'Menuiserie',
  maconnerie: 'Maçonnerie',
  peinture: 'Peinture',
  carrelage: 'Carrelage',
  soudure: 'Soudure',
  serrurerie: 'Serrurerie',
  vitrerie: 'Vitrerie',
  electromenager: 'Électroménager',
  informatique: 'Informatique',
  videosurveillance: 'Vidéosurveillance',
  groupe_electrogene: 'Groupe électrogène',
  nettoyage: 'Nettoyage',
  jardinage: 'Jardinage',
  demenagement: 'Déménagement',
  autre: 'Autre service',
}

export const URGENCES: Readonly<Record<Urgence, { libelle: string; aide: string }>> = {
  normale: { libelle: 'Normale', aide: 'Dans les prochains jours' },
  urgente: { libelle: 'Urgente', aide: 'Gêne importante, à traiter vite' },
  critique: { libelle: 'Critique', aide: 'Activité arrêtée ou danger' },
}

export type Ton = 'neutre' | 'action' | 'succes' | 'alerte' | 'fin'

/** Ce que le client lit du statut : jamais les termes internes. */
export const STATUTS: Readonly<Record<Statut, { libelle: string; explication: string; ton: Ton }>> = {
  NOUVELLE: {
    libelle: 'Reçue',
    explication: 'BARA’CHAP a bien reçu votre demande et va l’étudier.',
    ton: 'neutre',
  },
  EN_QUALIFICATION: {
    libelle: 'En cours d’étude',
    explication: 'Nous consultons nos réparateurs pour vous proposer un prix.',
    ton: 'neutre',
  },
  DEVIS_ENVOYE: {
    libelle: 'Devis à examiner',
    explication: 'Un devis vous attend : acceptez-le ou refusez-le.',
    ton: 'action',
  },
  DEVIS_REFUSE: {
    libelle: 'Devis refusé',
    explication: 'Le devis n’a pas été retenu. BARA’CHAP peut vous en proposer un autre.',
    ton: 'neutre',
  },
  ACCEPTEE: {
    libelle: 'Devis accepté',
    explication: 'Merci. Un réparateur sera programmé dès l’acompte reçu.',
    ton: 'succes',
  },
  AFFECTEE: {
    libelle: 'Réparateur programmé',
    explication: 'Un réparateur est prévu. Vérifiez le lieu et le contact sur place.',
    ton: 'succes',
  },
  EN_COURS: { libelle: 'Travaux en cours', explication: 'Le réparateur est à l’œuvre.', ton: 'succes' },
  PREUVES_ENVOYEES: {
    libelle: 'Travaux à valider',
    explication: 'Les travaux sont terminés : vérifiez-les et validez-les.',
    ton: 'action',
  },
  VALIDEE: { libelle: 'Travaux validés', explication: 'La facture va vous être envoyée.', ton: 'succes' },
  FACTUREE: { libelle: 'Facturée', explication: 'La facture est disponible.', ton: 'action' },
  CLOTUREE: { libelle: 'Terminée', explication: 'Dossier réglé et clôturé. Merci !', ton: 'fin' },
  EN_LITIGE: {
    libelle: 'Litige en cours',
    explication: 'BARA’CHAP examine la situation et revient vers vous.',
    ton: 'alerte',
  },
  ANNULEE: { libelle: 'Annulée', explication: 'Cette demande a été annulée.', ton: 'fin' },
}

/** Reprend les règles du back (app/modules/demandes/service.py). */
const ANNULABLES: ReadonlySet<Statut> = new Set([
  'NOUVELLE',
  'EN_QUALIFICATION',
  'DEVIS_ENVOYE',
  'DEVIS_REFUSE',
  'ACCEPTEE',
  'AFFECTEE',
])
const FICHIERS_AJOUTABLES: ReadonlySet<Statut> = new Set(['NOUVELLE', 'EN_QUALIFICATION'])

export const FICHIERS_MAX = 10

export const peutAnnuler = (statut: Statut) => ANNULABLES.has(statut)
export const peutChangerLieu = (statut: Statut) => ANNULABLES.has(statut)
export const peutAjouterFichiers = (statut: Statut) => FICHIERS_AJOUTABLES.has(statut)

// ---------------------------------------------------------------- Lectures

export const CLE_DEMANDES = ['demandes'] as const

export const requeteDemandes = queryOptions({
  queryKey: [...CLE_DEMANDES, 'liste'],
  queryFn: () => exiger(api.GET('/api/v1/demandes', { params: { query: { limite: 100 } } })) as Promise<Demande[]>,
})

export const requeteDemande = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id],
    queryFn: () =>
      exiger(api.GET('/api/v1/demandes/{demande_id}', { params: { path: { demande_id: id } } })) as Promise<Demande>,
  })

export const requetePieces = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id, 'pieces'],
    queryFn: () =>
      exiger(api.GET('/api/v1/demandes/{demande_id}/pieces-jointes', { params: { path: { demande_id: id } } })),
  })

export const requeteLieu = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id, 'lieu'],
    queryFn: () =>
      exiger(api.GET('/api/v1/demandes/{demande_id}/localisation', { params: { path: { demande_id: id } } })),
  })

export const requeteMessages = (id: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, id, 'messages'],
    queryFn: () =>
      exiger(
        api.GET('/api/v1/demandes/{demande_id}/messages', {
          params: { path: { demande_id: id }, query: { limite: 100 } },
        }),
      ),
    // Pas de notification poussée : on relit le fil régulièrement tant qu'il est affiché.
    refetchInterval: 15_000,
  })

/** Contenu d'une photo ou d'une note vocale : il faut le jeton, donc pas de <img src> direct. */
export const requeteContenuPiece = (pieceId: string) =>
  queryOptions({
    queryKey: ['pieces', pieceId, 'contenu'],
    queryFn: async () =>
      (await exiger(
        api.GET('/api/v1/pieces-jointes/{piece_id}/contenu', {
          params: { path: { piece_id: pieceId } },
          parseAs: 'blob',
        }),
      )) as Blob,
    staleTime: Infinity,
    // Un Blob ne se sérialise pas en JSON : pas de copie hors ligne.
    meta: { persister: false },
  })

export async function annulerDemande(id: string, motif?: string): Promise<Demande> {
  return (await exiger(
    api.POST('/api/v1/demandes/{demande_id}/annuler', {
      params: { path: { demande_id: id } },
      body: motif ? { motif } : null,
    }),
  )) as Demande
}

// ---------------------------------------------------------------- Écritures hors ligne

export interface SaisieDemande {
  categorie: Metier
  urgence: Urgence
  description: string
  commune: Schema<'Commune'>
  photos: File[]
  vocal?: Blob | undefined
  lieu?: Lieu | undefined
}

const EXTENSIONS_AUDIO: Readonly<Record<string, string>> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
}

function nomVocal(blob: Blob): string {
  const mime = blob.type.split(';')[0] ?? ''
  return `note-vocale.${EXTENSIONS_AUDIO[mime] ?? 'webm'}`
}

type Destination = { demande_id: string } | { parent: string }

function cheminDe(destination: Destination, suite: string): string {
  const id = 'demande_id' in destination ? destination.demande_id : MARQUE_PARENT
  return `/api/v1/demandes/${id}/${suite}`
}

async function mettreFichiersEnFile(destination: Destination, photos: File[], vocal?: Blob): Promise<void> {
  const fichiers: { blob: Blob; nom: string; libelle: string }[] = [
    ...photos.map((photo, rang) => ({ blob: photo, nom: `photo-${rang + 1}.jpg`, libelle: 'Photo' })),
    ...(vocal ? [{ blob: vocal, nom: nomVocal(vocal), libelle: 'Note vocale' }] : []),
  ]
  for (const { blob, nom, libelle } of fichiers) {
    await mettreEnFile({
      chemin: cheminDe(destination, 'pieces-jointes'),
      corps: { type: 'formulaire', champs: {}, fichier: { champ: 'fichier', blob, nom } },
      libelle,
      nature: 'piece',
      ...destination,
    })
  }
}

async function mettreLieuEnFile(destination: Destination, lieu: Lieu): Promise<void> {
  await mettreEnFile({
    methode: 'PUT',
    chemin: cheminDe(destination, 'localisation'),
    corps: { type: 'json', donnees: { ...lieu } },
    libelle: "Lieu d'intervention",
    nature: 'lieu',
    ...destination,
  })
}

/**
 * Met la demande et tout ce qui l'accompagne dans la file, puis lance l'envoi.
 * Fonctionne sans réseau : tout partira dès que possible, dans l'ordre.
 */
export async function envoyerDemande(saisie: SaisieDemande): Promise<string> {
  const demande = await mettreEnFile({
    chemin: '/api/v1/demandes',
    corps: {
      type: 'json',
      donnees: {
        categorie: saisie.categorie,
        urgence: saisie.urgence,
        description: saisie.description,
        commune: saisie.commune,
      } satisfies Omit<Schema<'DemandeCreation'>, 'cle_envoi'>,
    },
    libelle: `Demande : ${METIERS[saisie.categorie]}`,
    nature: 'demande',
  })
  const parent = { parent: demande.cle_envoi }
  await mettreFichiersEnFile(parent, saisie.photos, saisie.vocal)
  if (saisie.lieu) await mettreLieuEnFile(parent, saisie.lieu)
  void traiterFile()
  return demande.cle_envoi
}

export async function envoyerFichiers(demandeId: string, photos: File[], vocal?: Blob): Promise<void> {
  await mettreFichiersEnFile({ demande_id: demandeId }, photos, vocal)
  void traiterFile()
}

export async function envoyerLieu(demandeId: string, lieu: Lieu): Promise<void> {
  await mettreLieuEnFile({ demande_id: demandeId }, lieu)
  void traiterFile()
}

/** Une photo, une note vocale ou un document PDF dans le fil de la demande. */
export async function envoyerFichierMessage(
  demandeId: string,
  fichier: { blob: Blob; nom?: string; genre: 'photo' | 'vocal' | 'document' },
): Promise<void> {
  const nom =
    fichier.genre === 'vocal'
      ? nomVocal(fichier.blob)
      : (fichier.nom ?? (fichier.genre === 'photo' ? 'photo.jpg' : 'document.pdf'))
  await mettreEnFile({
    chemin: `/api/v1/demandes/${demandeId}/messages/fichier`,
    corps: { type: 'formulaire', champs: {}, fichier: { champ: 'fichier', blob: fichier.blob, nom } },
    libelle: LIBELLES_FICHIER[fichier.genre],
    nature: 'message',
    demande_id: demandeId,
  })
  void traiterFile()
}

const LIBELLES_FICHIER = { photo: 'Photo', vocal: 'Note vocale', document: 'Document' } as const

export async function envoyerMessage(demandeId: string, contenu: string): Promise<void> {
  await mettreEnFile({
    chemin: `/api/v1/demandes/${demandeId}/messages`,
    corps: { type: 'json', donnees: { contenu } },
    libelle: 'Message',
    nature: 'message',
    demande_id: demandeId,
  })
  void traiterFile()
}
