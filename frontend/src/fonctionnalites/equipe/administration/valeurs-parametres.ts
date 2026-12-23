/**
 * Les paramètres métier se stockent tous en entiers ; l'unité se déduit de la clé
 * (app/modules/parametres/service.py). Les taux sont en pour mille (200 = 20 %) : l'écran les
 * montre et les saisit en pour cent, avec une décimale au plus.
 */
import { formaterFcfa } from '@/lib/formats'

export type Unite = 'taux' | 'fcfa' | 'jours' | 'heures' | 'minutes' | 'heure' | 'nombre'

const MONTANTS = new Set([
  'plafond_encours_defaut',
  'marge_min_montant',
  'frais_deplacement_annulation',
  'diagnostic_prix_client',
  'diagnostic_part_reparateur',
])

export function uniteDuParametre(cle: string): Unite {
  if (cle.endsWith('_taux')) return 'taux'
  if (MONTANTS.has(cle)) return 'fcfa'
  if (cle === 'heure_ouverture' || cle === 'heure_fermeture') return 'heure'
  if (cle.endsWith('_jours') || cle === 'jours_ouvres_par_semaine') return 'jours'
  if (cle.endsWith('_heures')) return 'heures'
  if (cle.endsWith('_minutes')) return 'minutes'
  return 'nombre'
}

/** Ce qui suit le champ de saisie. */
export const SUFFIXES: Readonly<Record<Unite, string>> = {
  taux: '%',
  fcfa: 'F CFA',
  jours: 'jours',
  heures: 'heures',
  minutes: 'minutes',
  heure: 'h',
  nombre: '',
}

const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const entier = new Intl.NumberFormat('fr-FR')

const pluriel = (n: number, mot: string) => `${entier.format(n)} ${mot}${n > 1 ? 's' : ''}`

export function formaterParametre(valeur: number, unite: Unite): string {
  switch (unite) {
    case 'taux':
      return `${decimal.format(valeur / 10)} %`
    case 'fcfa':
      return formaterFcfa(valeur)
    case 'jours':
      return pluriel(valeur, 'jour')
    case 'heures':
      return pluriel(valeur, 'heure')
    case 'minutes':
      return pluriel(valeur, 'minute')
    case 'heure':
      return `${valeur} h`
    case 'nombre':
      return entier.format(valeur)
  }
}

/** La valeur telle qu'elle apparaît dans le champ (« 20,5 » pour un taux de 205 ‰). */
export function versSaisie(valeur: number, unite: Unite): string {
  return unite === 'taux' ? String(valeur / 10).replace('.', ',') : String(valeur)
}

/** La saisie en valeur stockée, ou `null` si elle n'est pas un nombre admis. */
export function depuisSaisie(texte: string, unite: Unite): number | null {
  const nettoye = texte.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')
  const motif = unite === 'taux' ? /^\d+(\.\d)?$/ : /^\d+$/
  if (!motif.test(nettoye)) return null
  const nombre = Number(nettoye)
  const valeur = unite === 'taux' ? Math.round(nombre * 10) : nombre
  return Number.isSafeInteger(valeur) ? valeur : null
}

export const MESSAGE_SAISIE: Readonly<Record<Unite, string>> = {
  taux: 'Un pourcentage, avec une décimale au plus (ex. 12,5)',
  fcfa: 'Un montant entier, sans décimale',
  jours: 'Un nombre entier de jours',
  heures: 'Un nombre entier d’heures',
  minutes: 'Un nombre entier de minutes',
  heure: 'Une heure pleine (ex. 8)',
  nombre: 'Un nombre entier',
}

export type Rubrique = 'prix' | 'fonctionnement' | 'delais' | 'objectifs' | 'autres'

/** Dans l'ordre de l'écran : l'argent d'abord, puis les horaires, les délais et les objectifs. */
export const RUBRIQUES: readonly { rubrique: Rubrique; titre: string; aide: string }[] = [
  { rubrique: 'prix', titre: 'Argent', aide: 'Acompte, marges, frais et prix fixes.' },
  { rubrique: 'fonctionnement', titre: 'Horaires et missions', aide: 'Quand on travaille et comment.' },
  { rubrique: 'delais', titre: 'Délais et relances', aide: 'Combien de temps avant d’agir.' },
  { rubrique: 'objectifs', titre: 'Objectifs', aide: 'Les cibles du tableau de bord.' },
  { rubrique: 'autres', titre: 'Autres', aide: '' },
]

/** L'ordre de lecture dans chaque rubrique ; une clé inconnue vient à la fin. */
const ORDRE = [
  'acompte_taux',
  'marge_min_taux',
  'marge_min_montant',
  'marge_cible_min_taux',
  'marge_cible_max_taux',
  'frais_encaissement_taux',
  'frais_reversement_taux',
  'diagnostic_prix_client',
  'diagnostic_part_reparateur',
  'frais_deplacement_annulation',
  'plafond_encours_defaut',
  'heure_ouverture',
  'heure_fermeture',
  'jours_ouvres_par_semaine',
  'consultation_max_reparateurs',
  'preuves_photos_min',
  'devis_validite_heures',
  'validation_auto_heures',
  'delai_paiement_client_jours',
  'relance_1_jours',
  'relance_2_jours',
  'blocage_impaye_jours',
  'delai_paiement_reparateur_heures',
  'garantie_jours',
  'conservation_candidature_jours',
]

export function trierParametres<T extends { cle: string }>(liste: readonly T[]): T[] {
  const rang = (cle: string) => {
    const i = ORDRE.indexOf(cle)
    return i === -1 ? ORDRE.length : i
  }
  return [...liste].sort((a, b) => rang(a.cle) - rang(b.cle) || a.cle.localeCompare(b.cle))
}

/** Le pas des boutons − et + (en valeur stockée : 5 ‰ = 0,5 %). */
export const PAS: Readonly<Record<Unite, number>> = {
  taux: 5,
  fcfa: 500,
  jours: 1,
  heures: 1,
  minutes: 5,
  heure: 1,
  nombre: 1,
}

/** Un curseur n'aide que si l'on peut viser une valeur : pas plus de 400 crans. */
export function avecCurseur(minimum: number, maximum: number, unite: Unite): boolean {
  return (maximum - minimum) / PAS[unite] <= 400
}

/** Ramène une valeur dans les bornes. */
export function ajuster(valeur: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, valeur))
}

export function messageBornes(minimum: number, maximum: number, unite: Unite): string {
  return `Entre ${formaterParametre(minimum, unite)} et ${formaterParametre(maximum, unite)}`
}

const FONCTIONNEMENT = new Set([
  'consultation_max_reparateurs',
  'preuves_photos_min',
  'heure_ouverture',
  'heure_fermeture',
  'jours_ouvres_par_semaine',
])

export function rubriqueDuParametre(cle: string): Rubrique {
  if (cle.startsWith('cible_')) return 'objectifs'
  if (FONCTIONNEMENT.has(cle)) return 'fonctionnement'
  const unite = uniteDuParametre(cle)
  if (unite === 'taux' || unite === 'fcfa') return 'prix'
  if (unite === 'jours' || unite === 'heures' || unite === 'minutes') return 'delais'
  return 'autres'
}

/**
 * Le libellé d'un paramètre, raccourci pour sa carte : le code de règle (« RG6 ») à part, et
 * sans ce que la valeur affichée dit déjà (l'unité, « en pour mille », l'exemple « 400 = 40 % »,
 * « Cible : » dans la rubrique Objectifs). La description complète reste dans la feuille.
 */
export function libelleCourt(description: string): { code: string | null; texte: string } {
  let texte = description.trim()
  let code: string | null = null
  const regle = /^(RG\d+)\s*:\s*/i.exec(texte)
  if (regle) {
    code = regle[1]!.toUpperCase()
    texte = texte.slice(regle[0].length)
  }
  texte = texte
    .replace(/^cible\s*:\s*/i, '')
    .replace(/\s*\([^)]*=[^)]*\)/g, '')
    .replace(/\s*\(pour mille\)/gi, '')
    .replace(/,?\s*en pour mille( du (prix client|versement))?/gi, (_m, _g, quoi?: string) =>
      quoi ? ` du ${quoi}` : '',
    )
    .replace(/,\s*en (FCFA|heures|jours|minutes)\b/gi, '')
    .replace(/\s*\((FCFA|heures)\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return { code, texte: texte.charAt(0).toUpperCase() + texte.slice(1) }
}
