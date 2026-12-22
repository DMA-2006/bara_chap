/**
 * Le tableau de bord du client : ce qui attend une action, et les compteurs des tuiles.
 * Logique pure, testée à part (tableau-de-bord.test.ts).
 */
import type { Demande, Metier, Statut } from '@/api/demandes'

import { estEnCours } from './suivi'

/** Ce que le client a à faire, en un verbe. */
export type ActionClient = 'devis' | 'valider' | 'facture'

export const ACTIONS_CLIENT: Readonly<Record<ActionClient, { libelle: string; statut: Statut }>> = {
  devis: { libelle: 'Voir le devis', statut: 'DEVIS_ENVOYE' },
  valider: { libelle: 'Valider les travaux', statut: 'PREUVES_ENVOYEES' },
  facture: { libelle: 'Voir la facture', statut: 'FACTUREE' },
}

const ACTION_DU_STATUT: Partial<Record<Statut, ActionClient>> = {
  DEVIS_ENVOYE: 'devis',
  PREUVES_ENVOYEES: 'valider',
  FACTUREE: 'facture',
}

/** Valider des travaux presse plus qu'un devis, qui presse plus qu'une facture. */
const PRIORITE: Readonly<Record<ActionClient, number>> = { valider: 0, devis: 1, facture: 2 }

export function actionsAFaire(demandes: readonly Demande[]): { demande: Demande; action: ActionClient }[] {
  return demandes
    .flatMap((demande) => {
      const action = ACTION_DU_STATUT[demande.statut]
      return action ? [{ demande, action }] : []
    })
    .sort((a, b) => PRIORITE[a.action] - PRIORITE[b.action] || b.demande.cree_le.localeCompare(a.demande.cree_le))
}

/** Les travaux sont faits : validés par le client, facturés ou clôturés. */
const TRAVAUX_FAITS: ReadonlySet<Statut> = new Set(['VALIDEE', 'FACTUREE', 'CLOTUREE'])

export interface Compteurs {
  enCours: number
  devisAVoir: number
  /** Travaux terminés (validés, facturés ou clôturés). */
  terminees: number
  total: number
}

export function compteurs(demandes: readonly Demande[]): Compteurs {
  return {
    enCours: demandes.filter(estEnCours).length,
    devisAVoir: demandes.filter((d) => d.statut === 'DEVIS_ENVOYE').length,
    terminees: demandes.filter((d) => TRAVAUX_FAITS.has(d.statut)).length,
    total: demandes.length,
  }
}

/** Le nombre de demandes par service, du plus demandé au moins demandé (ordre alphabétique à égalité). */
export function parService(demandes: readonly Pick<Demande, 'categorie'>[]): { metier: Metier; nombre: number }[] {
  const comptes = new Map<Metier, number>()
  for (const d of demandes) comptes.set(d.categorie, (comptes.get(d.categorie) ?? 0) + 1)
  return [...comptes]
    .map(([metier, nombre]) => ({ metier, nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.metier.localeCompare(b.metier))
}

/** Les plus récentes d'abord, `nombre` au plus. */
export function plusRecentes(demandes: readonly Demande[], nombre: number): Demande[] {
  return [...demandes].sort((a, b) => b.cree_le.localeCompare(a.cree_le)).slice(0, nombre)
}

/** Le prénom pour « Bonjour Awa » : le premier mot du nom, sinon rien. */
export function prenomDe(nom: string): string {
  return nom.trim().split(/\s+/)[0] ?? ''
}
