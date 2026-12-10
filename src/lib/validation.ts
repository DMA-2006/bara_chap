/**
 * Règles de saisie partagées. Elles reprennent celles du back (app/core/types.py) pour
 * répondre tout de suite ; le back reste juge.
 */
import { z } from 'zod'

import type { Commune } from '@/api/types'

/** Même normalisation que le back : +225 suivi de 01, 05 ou 07 et 8 chiffres. */
export function normaliserTelephone(valeur: string): string | null {
  let numero = valeur.replace(/[\s.\-()]/g, '')
  if (numero.startsWith('00225')) numero = `+${numero.slice(2)}`
  else if (!numero.startsWith('+')) numero = `+225${numero}`
  return /^\+225(01|05|07)\d{8}$/.test(numero) ? numero : null
}

export const champCourriel = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Adresse e-mail invalide, par exemple awa@exemple.ci' }))

export const champTelephone = z.string().refine((valeur) => normaliserTelephone(valeur) !== null, {
  error: 'Numéro de mobile ivoirien attendu, par exemple 07 00 00 00 00',
})

export function champTexte(longueurMax: number, nom: string) {
  return z
    .string()
    .trim()
    .min(1, { error: `${nom} est obligatoire` })
    .max(longueurMax, { error: `${nom} : ${longueurMax} caractères au plus` })
}

/** Libellés des communes. Le type oblige à suivre la liste du back. */
export const COMMUNES: Readonly<Record<Commune, string>> = {
  abobo: 'Abobo',
  adjame: 'Adjamé',
  anyama: 'Anyama',
  attecoube: 'Attécoubé',
  bingerville: 'Bingerville',
  cocody: 'Cocody',
  koumassi: 'Koumassi',
  marcory: 'Marcory',
  plateau: 'Plateau',
  port_bouet: 'Port-Bouët',
  songon: 'Songon',
  treichville: 'Treichville',
  yopougon: 'Yopougon',
}

export const champCommune = z.enum(Object.keys(COMMUNES) as [Commune, ...Commune[]], {
  error: 'Choisissez une commune',
})
