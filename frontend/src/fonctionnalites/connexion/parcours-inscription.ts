/**
 * La logique du parcours d'inscription, sans React : les étapes, leurs règles de saisie
 * (les mêmes que le back, pour répondre tout de suite) et le corps envoyé à
 * POST /auth/creer-compte.
 */
import { z } from 'zod'

import type { Metier } from '@/api/demandes'
import { ErreurApi } from '@/api/erreurs'
import type { CorpsCreationCompte, TypeCompte } from '@/api/inscription'
import type { Commune, Schema } from '@/api/types'
import {
  champCommune,
  champCourriel,
  champsNouveauMotDePasse,
  champTelephone,
  champTexte,
  confirmationIdentique,
  ERREUR_CONFIRMATION,
  normaliserTelephone,
} from '@/lib/validation'

/** Tout ce que la personne a saisi, gardé d'une étape à l'autre (et au retour en arrière). */
export type Saisie = {
  type_compte: TypeCompte | null
  /** « Trouver des prestataires ». */
  client: boolean
  /** « Proposer mes services ». */
  prestataire: boolean
  nom: string
  telephone: string
  email: string
  mot_de_passe: string
  confirmation: string
  commune: Commune | ''
  adresse: string
  nom_entreprise: string
  metiers: Metier[]
  communes: Commune[]
  numero_paiement: string
  /** L'application qui reçoit les gains ; vide : non précisée. */
  moyen_paiement: Schema<'MoyenMobile'> | null
  reference_nom: string
  reference_telephone: string
  code_secret: string
}

export function saisieInitiale({ prestataire = false }: { prestataire?: boolean } = {}): Saisie {
  return {
    type_compte: null,
    client: false,
    prestataire,
    nom: '',
    telephone: '',
    email: '',
    mot_de_passe: '',
    confirmation: '',
    commune: '',
    adresse: '',
    nom_entreprise: '',
    metiers: [],
    communes: [],
    numero_paiement: '',
    moyen_paiement: null,
    reference_nom: '',
    reference_telephone: '',
    code_secret: '',
  }
}

/** Ce que reçoit chaque étape : la saisie en cours, et de quoi avancer ou reculer en la gardant. */
export type PropsEtape = {
  saisie: Saisie
  onSuivant: (partiel: Partial<Saisie>) => void
  onRetour?: ((partiel: Partial<Saisie>) => void) | undefined
}

export type NomEtape =
  'profil' | 'objectifs' | 'identite' | 'lieu' | 'services' | 'paiement' | 'code_secret' | 'verification'

/** Les étapes à parcourir : services et paiement seulement pour qui propose ses services. */
export function etapesDuParcours({ prestataire }: Pick<Saisie, 'prestataire'>): NomEtape[] {
  return [
    'profil',
    'objectifs',
    'identite',
    'lieu',
    ...(prestataire ? (['services', 'paiement'] as const) : []),
    'code_secret',
    'verification',
  ]
}

// --- Règles de chaque étape ------------------------------------------------------------

export const schemaProfil = z.object({
  type_compte: z.enum(['particulier', 'entreprise'], { error: 'Choisissez Particulier ou Entreprise' }),
})

export const schemaObjectifs = z
  .object({ client: z.boolean(), prestataire: z.boolean() })
  .refine((choix) => choix.client || choix.prestataire, {
    path: ['client'],
    error: 'Choisissez au moins une option',
  })

export const schemaIdentite = z
  .object({
    nom: champTexte(120, 'Votre nom'),
    telephone: champTelephone,
    email: champCourriel,
    ...champsNouveauMotDePasse,
  })
  .refine(confirmationIdentique, ERREUR_CONFIRMATION)

/** Le lieu : la commune toujours ; le quartier pour un client ; le nom d'une entreprise cliente. */
export function schemaLieu({ client, type_compte }: Pick<Saisie, 'client' | 'type_compte'>) {
  return z.object({
    commune: champCommune,
    adresse: client ? champTexte(300, 'Le quartier ou repère') : z.string(),
    nom_entreprise: client && type_compte === 'entreprise' ? champTexte(160, 'Le nom de l’entreprise') : z.string(),
  })
}

export const schemaServices = z.object({
  metiers: z.array(z.custom<Metier>()).min(1, { error: 'Choisissez au moins un service' }),
  communes: z.array(z.custom<Commune>()).min(1, { error: 'Choisissez au moins une commune' }),
})

const ERREUR_TELEPHONE = 'Numéro de mobile ivoirien attendu, par exemple 07 00 00 00 00'

/** Paiement et référence : tout est facultatif, mais une référence se donne en entier. */
export function schemaPaiement({ telephone }: Pick<Saisie, 'telephone'>) {
  return z
    .object({
      numero_paiement: z.string().trim(),
      moyen_paiement: z.enum(['wave', 'orange_money', 'mtn_money', 'moov_money']).nullable(),
      reference_nom: z.string().trim().max(120, { error: 'Le nom : 120 caractères au plus' }),
      reference_telephone: z.string().trim(),
    })
    .superRefine((saisie, ctx) => {
      if (saisie.numero_paiement && normaliserTelephone(saisie.numero_paiement) === null) {
        ctx.addIssue({ code: 'custom', path: ['numero_paiement'], message: 'Numéro Mobile Money ivoirien attendu' })
      }
      if (saisie.reference_telephone && !saisie.reference_nom) {
        ctx.addIssue({ code: 'custom', path: ['reference_nom'], message: 'Indiquez aussi son nom' })
      }
      if (saisie.reference_nom && !saisie.reference_telephone) {
        ctx.addIssue({ code: 'custom', path: ['reference_telephone'], message: 'Indiquez aussi son téléphone' })
      }
      if (!saisie.reference_telephone) return
      const reference = normaliserTelephone(saisie.reference_telephone)
      if (reference === null) {
        ctx.addIssue({ code: 'custom', path: ['reference_telephone'], message: ERREUR_TELEPHONE })
      } else if (reference === normaliserTelephone(telephone)) {
        ctx.addIssue({
          code: 'custom',
          path: ['reference_telephone'],
          message: 'La référence doit être une autre personne que vous',
        })
      }
    })
}

export const LONGUEUR_CODE_SECRET = 4

/** 0000, 1111, 1234, 9876… : trop faciles à deviner pour protéger un paiement. */
export function codeTropSimple(code: string): boolean {
  const chiffres = [...code].map(Number)
  const ecarts = chiffres.slice(1).map((chiffre, i) => chiffre - chiffres[i]!)
  return ecarts.length > 0 && ecarts.every((ecart) => ecart === ecarts[0] && Math.abs(ecart) <= 1)
}

/** Le refus d'un code secret choisi, ou null s'il convient. */
export function refusCodeSecret(code: string): string | null {
  if (!/^\d{4}$/.test(code)) return 'Le code secret a 4 chiffres'
  if (codeTropSimple(code)) return 'Ce code est trop facile à deviner : choisissez-en un autre'
  return null
}

// --- Envoi -----------------------------------------------------------------------------

function telephone(valeur: string): string {
  return normaliserTelephone(valeur) ?? valeur.trim()
}

/** Le corps de POST /auth/creer-compte : seulement les champs utiles au profil choisi. */
export function corpsCreation(saisie: Saisie, jetonInscription: string): CorpsCreationCompte {
  const { client, prestataire } = saisie
  const corps: CorpsCreationCompte = {
    jeton_inscription: jetonInscription,
    type_compte: saisie.type_compte ?? 'particulier',
    nom: saisie.nom.trim(),
    telephone: telephone(saisie.telephone),
    mot_de_passe: saisie.mot_de_passe,
    code_secret: saisie.code_secret,
    client,
    prestataire,
    commune: saisie.commune as Commune,
  }
  if (client) {
    corps.adresse = saisie.adresse.trim()
    if (saisie.type_compte === 'entreprise') corps.nom_entreprise = saisie.nom_entreprise.trim()
  }
  if (prestataire) {
    corps.metiers = saisie.metiers
    corps.communes = saisie.communes
    // Vide : le back paie sur le numéro de téléphone.
    if (saisie.numero_paiement.trim()) corps.numero_paiement = telephone(saisie.numero_paiement)
    if (saisie.moyen_paiement) corps.moyen_paiement = saisie.moyen_paiement
    if (saisie.reference_nom.trim() && saisie.reference_telephone.trim()) {
      corps.reference_nom = saisie.reference_nom.trim()
      corps.reference_telephone = telephone(saisie.reference_telephone)
    }
  }
  return corps
}

const ETAPE_DU_CHAMP: Readonly<Record<string, NomEtape>> = {
  type_compte: 'profil',
  client: 'objectifs',
  prestataire: 'objectifs',
  nom: 'identite',
  telephone: 'identite',
  mot_de_passe: 'identite',
  commune: 'lieu',
  adresse: 'lieu',
  nom_entreprise: 'lieu',
  metiers: 'services',
  communes: 'services',
  numero_paiement: 'paiement',
  moyen_paiement: 'paiement',
  reference_nom: 'paiement',
  reference_telephone: 'paiement',
  code_secret: 'code_secret',
}

const ETAPE_DU_CODE: Readonly<Record<string, NomEtape>> = {
  email_deja_utilise: 'identite',
  reference_invalide: 'paiement',
  nom_entreprise_requis: 'lieu',
  prestataire_incomplet: 'services',
}

/** L'étape à corriger après un refus du back, ou null si rien n'est à corriger dans le formulaire. */
export function etapeACorriger(erreur: unknown): NomEtape | null {
  if (!(erreur instanceof ErreurApi)) return null
  const parCode = ETAPE_DU_CODE[erreur.code]
  if (parCode) return parCode
  for (const champ of Object.keys(erreur.champs)) {
    const etape = ETAPE_DU_CHAMP[champ]
    if (etape) return etape
  }
  return null
}
