/**
 * File d'envoi hors ligne.
 *
 * Chaque écriture (demande, photo, note vocale, lieu, message) est d'abord gardée ici, puis
 * envoyée. Sans réseau, elle attend et repart : au démarrage, au retour du réseau, au retour
 * au premier plan et toutes les 30 secondes. Une création (POST) porte une `cle_envoi`
 * (UUID) : le back reconnaît une clé déjà reçue et répond sans créer de doublon.
 *
 * Envois liés : une photo ne peut partir qu'avec l'identifiant de sa demande, que le serveur
 * attribue. Elle est mise en file avec `parent` (la `cle_envoi` de la demande) et un chemin
 * contenant `{parent}`, remplacé par l'identifiant reçu quand la demande est créée.
 *
 * Pas de Background Sync : l'API n'existe pas sur iOS.
 */
import Dexie, { type EntityTable } from 'dexie'

import { API_BASE, enTeteAutorisation } from '@/api/client'
import { versErreurApi } from '@/api/erreurs'
import { signalerSessionExpiree } from '@/lib/session'
import { nouvelIdentifiant } from './identifiant'

type CorpsJson = { type: 'json'; donnees: Record<string, unknown> }

/** Un fichier tel qu'on le confie à la file. */
export type CorpsSaisi =
  | CorpsJson
  | { type: 'formulaire'; champs: Record<string, string>; fichier: { champ: string; blob: Blob; nom: string } }

/**
 * Un fichier tel que la file le garde : en octets, pas en Blob. Certaines versions de
 * Safari iOS conservent mal les Blob dans IndexedDB ; un ArrayBuffer passe partout.
 */
export type CorpsEnvoi =
  | CorpsJson
  | {
      type: 'formulaire'
      champs: Record<string, string>
      fichier: { champ: string; octets: ArrayBuffer; type_mime: string; nom: string }
    }

export type EtatEnvoi = 'en_attente' | 'refuse'

/** Ce que représente l'envoi, pour l'afficher au bon endroit. */
export type NatureEnvoi = 'demande' | 'piece' | 'lieu' | 'message' | 'photo_chantier' | 'etape' | 'document'

export const MARQUE_PARENT = '{parent}'

export interface Envoi {
  cle_envoi: string
  methode: 'POST' | 'PUT'
  /** Chemin de l'API, par exemple `/api/v1/demandes/{parent}/pieces-jointes`. */
  chemin: string
  corps: CorpsEnvoi
  /** Ce que l'utilisateur lit dans la liste des envois en attente. */
  libelle: string
  nature: NatureEnvoi
  /** Demande concernée, une fois son identifiant connu. */
  demande_id?: string
  /** `cle_envoi` de l'envoi dont la réponse donne l'identifiant `{parent}`. */
  parent?: string
  cree_le: number
  tentatives: number
  etat: EtatEnvoi
  erreur?: { code: string; message: string }
}

class BaseEnvois extends Dexie {
  envois!: EntityTable<Envoi, 'cle_envoi'>

  constructor() {
    super('barachap-envois')
    this.version(1).stores({ envois: 'cle_envoi, etat, cree_le' })
    this.version(2)
      .stores({ envois: 'cle_envoi, etat, cree_le, parent, demande_id' })
      .upgrade((transaction) =>
        transaction
          .table<Envoi>('envois')
          .toCollection()
          .modify((envoi) => {
            envoi.methode ??= 'POST'
            envoi.nature ??= 'message'
          }),
      )
  }
}

export const baseEnvois = new BaseEnvois()

// Horodatage strictement croissant : une demande et ses photos, créées dans la même
// milliseconde, partent quand même dans l'ordre.
let dernierHorodatage = 0
function horodatage(): number {
  dernierHorodatage = Math.max(Date.now(), dernierHorodatage + 1)
  return dernierHorodatage
}

export interface NouvelEnvoi {
  methode?: 'POST' | 'PUT'
  chemin: string
  corps: CorpsSaisi
  libelle: string
  nature: NatureEnvoi
  demande_id?: string
  parent?: string
  /**
   * POST sans `cle_envoi` : pour une action que le back reconnaît déjà (démarrer, terminer)
   * et dont le schéma refuse un champ en trop.
   */
  sansCle?: boolean
}

async function versStockage(corps: CorpsSaisi, cle_envoi: string | undefined): Promise<CorpsEnvoi> {
  const cle: Record<string, string> = cle_envoi ? { cle_envoi } : {}
  if (corps.type === 'json') return { ...corps, donnees: { ...corps.donnees, ...cle } }
  const { champ, blob, nom } = corps.fichier
  return {
    type: 'formulaire',
    champs: { ...corps.champs, ...cle },
    fichier: { champ, nom, octets: await blob.arrayBuffer(), type_mime: blob.type },
  }
}

/** Écrit un envoi dans la file. Une création (POST) reçoit sa `cle_envoi`. Ne l'envoie pas. */
export async function mettreEnFile(nouvel: NouvelEnvoi): Promise<Envoi> {
  const { sansCle, ...reste } = nouvel
  const methode = nouvel.methode ?? 'POST'
  const cle_envoi = nouvelIdentifiant()
  // Un PUT remplace une valeur : il est idempotent sans clé, et le back refuse un champ en trop.
  const corps = await versStockage(nouvel.corps, methode === 'POST' && !sansCle ? cle_envoi : undefined)
  const envoi: Envoi = {
    ...reste,
    cle_envoi,
    methode,
    corps,
    cree_le: horodatage(),
    tentatives: 0,
    etat: 'en_attente',
  }
  await baseEnvois.envois.add(envoi)
  return envoi
}

export type Expediteur = (envoi: Envoi) => Promise<Response>

export const expedierParFetch: Expediteur = (envoi) => {
  const enTetes: Record<string, string> = enTeteAutorisation()
  let corps: BodyInit
  if (envoi.corps.type === 'json') {
    enTetes['Content-Type'] = 'application/json'
    corps = JSON.stringify(envoi.corps.donnees)
  } else {
    const formulaire = new FormData()
    for (const [nom, valeur] of Object.entries(envoi.corps.champs)) formulaire.append(nom, valeur)
    const { champ, octets, type_mime, nom } = envoi.corps.fichier
    formulaire.append(champ, new Blob([octets], { type: type_mime }), nom)
    corps = formulaire
  }
  return fetch(new URL(envoi.chemin, API_BASE), { method: envoi.methode, headers: enTetes, body: corps })
}

async function lireCorps(reponse: Response): Promise<unknown> {
  try {
    return await reponse.json()
  } catch {
    return null
  }
}

type Ecouteur = (envoi: Envoi, reponse: unknown) => void
const ecouteurs = new Set<Ecouteur>()

/** Prévient à chaque envoi abouti (pour rafraîchir les données affichées). */
export function surEnvoiAbouti(ecouteur: Ecouteur): () => void {
  ecouteurs.add(ecouteur)
  return () => ecouteurs.delete(ecouteur)
}

/** Le parent est créé : ses envois liés reçoivent son identifiant. */
async function aboutir(envoi: Envoi, reponse: unknown): Promise<void> {
  const id = reponse && typeof reponse === 'object' && 'id' in reponse ? reponse.id : undefined
  await baseEnvois.transaction('rw', baseEnvois.envois, async () => {
    if (typeof id === 'string') {
      await baseEnvois.envois
        .where('parent')
        .equals(envoi.cle_envoi)
        .modify((enfant) => {
          enfant.chemin = enfant.chemin.replace(MARQUE_PARENT, id)
          enfant.demande_id = id
          delete enfant.parent
        })
    }
    await baseEnvois.envois.delete(envoi.cle_envoi)
  })
}

async function refuser(envoi: Envoi, code: string, message: string): Promise<void> {
  await baseEnvois.envois.update(envoi.cle_envoi, {
    etat: 'refuse',
    tentatives: envoi.tentatives + 1,
    erreur: { code, message },
  })
}

export interface BilanFile {
  envoyes: number
  refuses: number
  restants: number
}

async function traiter(expedier: Expediteur): Promise<BilanFile> {
  const bilan: BilanFile = { envoyes: 0, refuses: 0, restants: 0 }
  const cles = (await baseEnvois.envois.where('etat').equals('en_attente').sortBy('cree_le')).map((e) => e.cle_envoi)

  for (const [rang, cle] of cles.entries()) {
    // Relu à chaque tour : l'envoi a pu recevoir l'identifiant de son parent entre-temps.
    const envoi = await baseEnvois.envois.get(cle)
    if (!envoi || envoi.etat !== 'en_attente') continue

    if (envoi.parent) {
      const parent = await baseEnvois.envois.get(envoi.parent)
      if (parent?.etat === 'en_attente') continue
      await refuser(envoi, 'demande_non_creee', "La demande liée n'a pas pu être créée.")
      bilan.refuses += 1
      continue
    }

    let reponse: Response
    try {
      reponse = await expedier(envoi)
    } catch {
      // Réseau absent : inutile d'essayer les suivants, et l'ordre est préservé.
      await baseEnvois.envois.update(cle, { tentatives: envoi.tentatives + 1 })
      bilan.restants = cles.length - rang
      return bilan
    }

    const corps = await lireCorps(reponse)
    if (reponse.ok) {
      await aboutir(envoi, corps)
      bilan.envoyes += 1
      for (const ecouteur of ecouteurs) ecouteur(envoi, corps)
      continue
    }

    const erreur = versErreurApi(reponse.status, corps)
    if (reponse.status === 401) {
      signalerSessionExpiree()
      bilan.restants = cles.length - rang
      return bilan
    }
    if (erreur.passagere) {
      await baseEnvois.envois.update(cle, { tentatives: envoi.tentatives + 1 })
      bilan.restants = cles.length - rang
      return bilan
    }
    // Refus métier : le renvoyer ne changera rien. Il reste visible pour l'utilisateur.
    await refuser(envoi, erreur.code, erreur.message)
    bilan.refuses += 1
  }
  return bilan
}

let enCours: Promise<BilanFile> | null = null

/** Envoie la file dans l'ordre. Un seul passage à la fois. */
export function traiterFile(expedier: Expediteur = expedierParFetch): Promise<BilanFile> {
  enCours ??= traiter(expedier).finally(() => {
    enCours = null
  })
  return enCours
}

/** Lance les envois automatiques. Renvoie la fonction qui les arrête. */
export function demarrerEnvois(intervalleMs = 30_000): () => void {
  const relancer = () => {
    if (navigator.onLine) void traiterFile()
  }
  const auPremierPlan = () => {
    if (document.visibilityState === 'visible') relancer()
  }
  relancer()
  window.addEventListener('online', relancer)
  document.addEventListener('visibilitychange', auPremierPlan)
  const minuterie = window.setInterval(relancer, intervalleMs)
  return () => {
    window.removeEventListener('online', relancer)
    document.removeEventListener('visibilitychange', auPremierPlan)
    window.clearInterval(minuterie)
  }
}

/** Retire un envoi de la file, avec les envois qui en dépendent. */
export async function abandonnerEnvoi(cle_envoi: string): Promise<void> {
  await baseEnvois.transaction('rw', baseEnvois.envois, async () => {
    await baseEnvois.envois.where('parent').equals(cle_envoi).delete()
    await baseEnvois.envois.delete(cle_envoi)
  })
}
