/**
 * Lieu d'intervention : règles de saisie et conversion vers ce que le back attend.
 * Séparé de ChampsLieu.tsx : un fichier de composants n'exporte que des composants.
 */
import type { UseFormReturn } from 'react-hook-form'
import { z } from 'zod'

import type { Lieu } from '@/api/demandes'
import { champTexte } from '@/lib/validation'

export const schemaLieu = z
  .object({
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    precision: z.number().nullable(),
    adresse: z.string().trim().max(300, { error: 'Adresse : 300 caractères au plus' }),
    contact_nom: champTexte(120, 'Le nom du contact'),
    // Même règle que le back : un fixe est admis pour le contact sur place.
    contact_telephone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9 .-]{6,18}[0-9]$/, { error: 'Numéro de téléphone invalide' }),
  })
  .refine((lieu) => lieu.latitude !== null || lieu.adresse !== '', {
    error: 'Donnez votre position ou une adresse',
    path: ['adresse'],
  })

export type SaisieLieu = z.input<typeof schemaLieu>

export function lieuVide(contact: { nom: string; telephone: string }): SaisieLieu {
  return {
    latitude: null,
    longitude: null,
    precision: null,
    adresse: '',
    contact_nom: contact.nom,
    contact_telephone: contact.telephone,
  }
}

/** Ce que le back attend (PUT /localisation). */
export function versLieu(saisie: z.output<typeof schemaLieu>): Lieu {
  return {
    latitude: saisie.latitude,
    longitude: saisie.longitude,
    adresse: saisie.adresse || null,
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
