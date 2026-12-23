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

/**
 * Libellés des communes et villes, dans l'ordre d'affichage : le district d'Abidjan, puis
 * l'intérieur du pays. Le type oblige à suivre la liste du back.
 */
export const COMMUNES: Readonly<Record<Commune, string>> = {
  abobo: 'Abidjan · Abobo',
  adjame: 'Abidjan · Adjamé',
  anyama: 'Abidjan · Anyama',
  attecoube: 'Abidjan · Attécoubé',
  bingerville: 'Abidjan · Bingerville',
  cocody: 'Abidjan · Cocody',
  koumassi: 'Abidjan · Koumassi',
  marcory: 'Abidjan · Marcory',
  plateau: 'Abidjan · Plateau',
  port_bouet: 'Abidjan · Port-Bouët',
  songon: 'Abidjan · Songon',
  treichville: 'Abidjan · Treichville',
  yopougon: 'Abidjan · Yopougon',
  abengourou: 'Abengourou',
  aboisso: 'Aboisso',
  adzope: 'Adzopé',
  agboville: 'Agboville',
  assinie: 'Assinie',
  bondoukou: 'Bondoukou',
  bongouanou: 'Bongouanou',
  bouafle: 'Bouaflé',
  bouake: 'Bouaké',
  bouna: 'Bouna',
  boundiali: 'Boundiali',
  dabou: 'Dabou',
  daloa: 'Daloa',
  danane: 'Danané',
  dimbokro: 'Dimbokro',
  divo: 'Divo',
  duekoue: 'Duékoué',
  ferkessedougou: 'Ferkessédougou',
  gagnoa: 'Gagnoa',
  grand_bassam: 'Grand-Bassam',
  grand_lahou: 'Grand-Lahou',
  guiglo: 'Guiglo',
  issia: 'Issia',
  jacqueville: 'Jacqueville',
  katiola: 'Katiola',
  korhogo: 'Korhogo',
  lakota: 'Lakota',
  man: 'Man',
  mankono: 'Mankono',
  odienne: 'Odienné',
  oume: 'Oumé',
  san_pedro: 'San-Pédro',
  sassandra: 'Sassandra',
  seguela: 'Séguéla',
  sinfra: 'Sinfra',
  soubre: 'Soubré',
  tiassale: 'Tiassalé',
  touba: 'Touba',
  toumodi: 'Toumodi',
  yamoussoukro: 'Yamoussoukro',
}

/** Les communes du district d'Abidjan. */
export const COMMUNES_ABIDJAN = [
  'abobo',
  'adjame',
  'anyama',
  'attecoube',
  'bingerville',
  'cocody',
  'koumassi',
  'marcory',
  'plateau',
  'port_bouet',
  'songon',
  'treichville',
  'yopougon',
] as const satisfies readonly Commune[]

export const champCommune = z.enum(Object.keys(COMMUNES) as [Commune, ...Commune[]], {
  error: 'Choisissez une commune',
})

/** Même règle que le back : 8 caractères au moins, dont une lettre et un chiffre. */
export const champMotDePasse = z
  .string()
  .min(8, { error: '8 caractères au moins' })
  .max(128, { error: '128 caractères au plus' })
  .refine((valeur) => /\p{L}/u.test(valeur) && /\d/.test(valeur), {
    error: 'Au moins une lettre et un chiffre',
  })

/** Le mot de passe et sa confirmation, à fusionner dans un schéma d'inscription. */
export const champsNouveauMotDePasse = {
  mot_de_passe: champMotDePasse,
  confirmation: z.string(),
}

export function confirmationIdentique(saisie: { mot_de_passe: string; confirmation: string }) {
  return saisie.mot_de_passe === saisie.confirmation
}

export const ERREUR_CONFIRMATION = {
  path: ['confirmation'],
  error: 'Les deux mots de passe ne sont pas identiques',
}
