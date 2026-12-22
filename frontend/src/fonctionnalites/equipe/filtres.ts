/**
 * Recherche et filtres des listes de l'équipe (file de travail, réseau de réparateurs).
 *
 * Le back ne propose pas de recherche texte sur `GET /demandes` ni `GET /reparateurs` : on
 * filtre côté navigateur les éléments chargés (100 au plus par étape ou par statut). Les filtres
 * vivent dans l'adresse, en listes séparées par des virgules (`?metier=plomberie,electricite`).
 */
import { METIERS, type Metier, type Statut, type Urgence } from '@/api/demandes'
import type { DemandeInterne } from '@/api/equipe'
import type { ReparateurInterne } from '@/api/reseau-reparateurs'
import type { Commune } from '@/api/types'
import { COMMUNES } from '@/lib/validation'

// ---------------------------------------------------------------- Texte

/** Minuscules, sans accents ni apostrophes typographiques : « Électricité » → « electricite ». */
export function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[’`]/g, "'")
    .toLowerCase()
}

const chiffres = (texte: string) => texte.replace(/\D/g, '')

/**
 * Chaque mot de la recherche doit apparaître quelque part (ordre libre). Un mot qui contient
 * des chiffres se compare aussi sans espaces ni signes : « 07 00 00 » trouve « +2250700000012 ».
 */
export function correspond(recherche: string, champs: readonly (string | null | undefined)[]): boolean {
  const mots = normaliser(recherche).split(/\s+/).filter(Boolean)
  if (mots.length === 0) return true
  const texte = normaliser(champs.filter(Boolean).join(' '))
  const nombres = chiffres(champs.filter(Boolean).join(' '))
  // Les chiffres d'un numéro saisi avec des espaces (« 07 00 00 ») forment un seul bloc.
  const blocChiffres = chiffres(recherche)
  const numeroEspace = /^[\d\s+.-]+$/.test(recherche.trim()) && blocChiffres.length >= 4
  if (numeroEspace && nombres.includes(blocChiffres)) return true
  return mots.every((mot) => texte.includes(mot) || (/\d/.test(mot) && nombres.includes(chiffres(mot))))
}

// ---------------------------------------------------------------- Adresse

/** Une liste lue dans l'adresse : seules les valeurs connues sont gardées, sans doublon. */
export function lireListe<T extends string>(valeur: unknown, connues: Readonly<Record<T, unknown>>): T[] {
  const brutes = Array.isArray(valeur) ? valeur : typeof valeur === 'string' ? valeur.split(',') : []
  const gardees = brutes.filter((v): v is T => typeof v === 'string' && Object.hasOwn(connues, v))
  return [...new Set(gardees)]
}

/** Une liste à écrire dans l'adresse : absente si vide (adresse propre). */
export function ecrireListe(valeurs: readonly string[]): string | undefined {
  return valeurs.length > 0 ? valeurs.join(',') : undefined
}

/** La recherche texte lue dans l'adresse (100 caractères au plus). */
export function lireTexte(valeur: unknown): string | undefined {
  if (typeof valeur !== 'string' && typeof valeur !== 'number') return undefined
  const texte = String(valeur).slice(0, 100)
  return texte.trim() ? texte : undefined
}

/** Les options d'un filtre : seulement les valeurs présentes dans la liste, plus celles déjà choisies. */
export function optionsPresentes<T extends string>(
  libelles: Readonly<Record<T, string>>,
  presentes: Iterable<T>,
  choisies: readonly T[] = [],
): Partial<Record<T, string>> {
  const gardees = new Set<T>([...presentes, ...choisies])
  return Object.fromEntries(
    (Object.keys(libelles) as T[]).filter((cle) => gardees.has(cle)).map((cle) => [cle, libelles[cle]]),
  ) as Partial<Record<T, string>>
}

/** Combien d'éléments portent chaque valeur (affiché à côté de chaque choix d'un menu). */
export function compterPar<T extends string>(valeurs: Iterable<T>): Partial<Record<T, number>> {
  const comptes: Partial<Record<T, number>> = {}
  for (const v of valeurs) comptes[v] = (comptes[v] ?? 0) + 1
  return comptes
}

// ---------------------------------------------------------------- Demandes

export type FiltresDemandes = {
  q?: string | undefined
  metiers?: readonly Metier[]
  communes?: readonly Commune[]
  urgences?: readonly Urgence[]
  statuts?: readonly Statut[]
}

const garde = <T>(choisies: readonly T[] | undefined, valeur: T) =>
  !choisies || choisies.length === 0 || choisies.includes(valeur)

/** Numéro, client, description, service, commune, adresse, contact sur place. */
export function filtrerDemandes(demandes: readonly DemandeInterne[], filtres: FiltresDemandes): DemandeInterne[] {
  return demandes.filter(
    (d) =>
      garde(filtres.metiers, d.categorie) &&
      garde(filtres.communes, d.commune) &&
      garde(filtres.urgences, d.urgence) &&
      garde(filtres.statuts, d.statut) &&
      correspond(filtres.q ?? '', [
        d.reference,
        d.entreprise_nom,
        d.description,
        METIERS[d.categorie],
        COMMUNES[d.commune],
        d.adresse,
        d.contact_nom,
        d.contact_telephone,
      ]),
  )
}

// ---------------------------------------------------------------- Réparateurs

export type FiltresReparateurs = {
  q?: string | undefined
  metiers?: readonly Metier[]
  communes?: readonly Commune[]
}

/** Nom, téléphone, services, communes. Un réparateur qui couvre une des communes choisies est gardé. */
export function filtrerReparateurs(
  reparateurs: readonly ReparateurInterne[],
  filtres: FiltresReparateurs,
): ReparateurInterne[] {
  const auMoinsUn = <T>(choisies: readonly T[] | undefined, valeurs: readonly T[]) =>
    !choisies || choisies.length === 0 || valeurs.some((v) => choisies.includes(v))
  return reparateurs.filter(
    (r) =>
      auMoinsUn(filtres.metiers, r.metiers) &&
      auMoinsUn(filtres.communes, r.communes) &&
      correspond(filtres.q ?? '', [
        r.nom,
        r.telephone,
        ...r.metiers.map((m) => METIERS[m]),
        ...r.communes.map((c) => COMMUNES[c]),
      ]),
  )
}

/** Combien de filtres sont actifs (recherche comprise) : pour « Effacer les filtres ». */
export function nombreFiltres(filtres: { q?: string | undefined } & Record<string, unknown>): number {
  return Object.entries(filtres).filter(([cle, valeur]) =>
    cle === 'q' ? typeof valeur === 'string' && valeur.trim() !== '' : Array.isArray(valeur) && valeur.length > 0,
  ).length
}
