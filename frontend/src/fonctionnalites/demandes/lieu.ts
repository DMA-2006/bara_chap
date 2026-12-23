/**
 * Lieu d'intervention : règles de saisie et conversion vers ce que le back attend.
 * Séparé de ChampsLieu.tsx : un fichier de composants n'exporte que des composants.
 *
 * En Côte d'Ivoire, les adresses postales n'existent presque pas : on localise par un point
 * GPS (épingle), le quartier et un repère (« derrière la pharmacie »). Le back n'a qu'un champ
 * `adresse` : quartier et repère y sont rangés ensemble, séparés par « · ».
 */
import type { UseFormReturn } from 'react-hook-form'
import { z } from 'zod'

import type { Lieu } from '@/api/demandes'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'
import type { PointGeo } from '@/lib/geo/distance'
import { champTexte } from '@/lib/validation'

const SEPARATEUR = ' · '

const CENTRES = Object.values(CENTRES_COMMUNES)

/**
 * « Choisir une commune » pose l'épingle au centre de la commune : c'est un repère pour déplacer
 * la carte, pas le lieu. L'envoyer tel quel guiderait le pro au mauvais endroit.
 */
export function estCentreDeCommune({ latitude, longitude }: PointGeo): boolean {
  return CENTRES.some((c) => Math.abs(c.latitude - latitude) < 2e-6 && Math.abs(c.longitude - longitude) < 2e-6)
}

export const schemaLieu = z
  .object({
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    precision: z.number().nullable(),
    quartier: z.string().trim().max(100, { error: 'Quartier : 100 caractères au plus' }),
    repere: z.string().trim().max(190, { error: 'Repère : 190 caractères au plus' }),
    contact_nom: champTexte(120, 'Le nom du contact'),
    // Même règle que le back : un fixe est admis pour le contact sur place.
    contact_telephone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9 .-]{6,18}[0-9]$/, { error: 'Numéro de téléphone invalide' }),
  })
  .refine((lieu) => lieu.latitude !== null || lieu.quartier !== '' || lieu.repere !== '', {
    error: 'Placez l’épingle ou donnez votre quartier',
    path: ['quartier'],
  })

export type SaisieLieu = z.input<typeof schemaLieu>

export function lieuVide(contact: { nom: string; telephone: string }): SaisieLieu {
  return {
    latitude: null,
    longitude: null,
    precision: null,
    quartier: '',
    repere: '',
    contact_nom: contact.nom,
    contact_telephone: contact.telephone,
  }
}

/** « Riviera 3 · derrière la pharmacie » ; null si rien n'est donné. */
export function composerAdresse(quartier: string, repere: string): string | null {
  const morceaux = [quartier.trim(), repere.trim()].filter(Boolean)
  return morceaux.length > 0 ? morceaux.join(SEPARATEUR) : null
}

/** L'inverse de `composerAdresse`, pour modifier un lieu déjà donné. */
export function decouperAdresse(adresse: string | null | undefined): { quartier: string; repere: string } {
  const texte = (adresse ?? '').trim()
  const coupure = texte.indexOf(SEPARATEUR)
  if (coupure < 0) return { quartier: texte, repere: '' }
  return { quartier: texte.slice(0, coupure), repere: texte.slice(coupure + SEPARATEUR.length) }
}

/** Ce que le back attend (PUT /localisation). */
export function versLieu(saisie: z.output<typeof schemaLieu>): Lieu {
  return {
    latitude: saisie.latitude,
    longitude: saisie.longitude,
    adresse: composerAdresse(saisie.quartier, saisie.repere),
    contact_nom: saisie.contact_nom,
    contact_telephone: saisie.contact_telephone,
  }
}

export type FormulaireAvecLieu = UseFormReturn<{ lieu: SaisieLieu }>

/**
 * Donne à ChampsLieu la partie `lieu` d'un formulaire plus large. Le typage de
 * react-hook-form est invariant : sans cette conversion, un formulaire qui a d'autres
 * champs que `lieu` serait refusé alors que ChampsLieu ne touche qu'à `lieu.*`.
 */
export function partieLieu<T extends { lieu: SaisieLieu }>(formulaire: UseFormReturn<T>): FormulaireAvecLieu {
  return formulaire as unknown as FormulaireAvecLieu
}
