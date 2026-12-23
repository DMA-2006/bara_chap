/**
 * Inscription unifiée : POST /auth/code, puis POST /auth/verifier (qui donne le
 * jeton_inscription, valable 15 minutes), puis POST /auth/creer-compte.
 */
import { api, exiger } from './client'
import type { Schema } from './types'

export type TypeCompte = Schema<'TypeClient'>
export type CorpsCreationCompte = Schema<'CreationCompte'>

/** Vérifie le code reçu par e-mail : jeton d'inscription, ou connexion si l'adresse a déjà un compte. */
export function verifierCode(email: string, code: string) {
  return exiger(api.POST('/api/v1/auth/verifier', { body: { email, code } }))
}

/** Crée le compte ; la réponse connecte directement. */
export function creerCompte(corps: CorpsCreationCompte) {
  return exiger(api.POST('/api/v1/auth/creer-compte', { body: corps }))
}
