import type { components } from './schema'

/** Raccourci vers les schémas générés : `Schema<'MonCompte'>`. */
export type Schema<Nom extends keyof components['schemas']> = components['schemas'][Nom]

export type Role = Schema<'Role'>
export type Commune = Schema<'Commune'>
export type MonCompte = Schema<'MonCompte'>
export type Utilisateur = Schema<'UtilisateurLu'>
