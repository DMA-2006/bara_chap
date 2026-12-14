/**
 * La frise d'avancement d'une demande, côté client : quatre grandes étapes déduites du statut
 * affiché (Exposée → Devis → Intervention → Terminé). C'est un résumé visuel, pas une règle métier.
 */
import type { Statut } from '@/api/demandes'
import type { Teinte } from '@/composants/teintes'

export type EtatEtape = 'faite' | 'actuelle' | 'a_venir'

export interface EtapeSuivi {
  libelle: string
  /** La couleur de l'étape, façon iOS : chaque étape a la sienne. */
  teinte: Teinte
  etat: EtatEtape
}

export const ETAPES: readonly { libelle: string; teinte: Teinte }[] = [
  { libelle: 'Exposée', teinte: 'bleu' },
  { libelle: 'Devis', teinte: 'orange' },
  { libelle: 'Intervention', teinte: 'violet' },
  { libelle: 'Terminé', teinte: 'vert' },
]

export const LIBELLES_ETAPES = ETAPES.map((e) => e.libelle)

/** Le rang de l'étape en cours pour chaque statut ; `null` : pas de frise (demande annulée). */
const RANGS: Readonly<Record<Statut, number | null>> = {
  NOUVELLE: 0,
  EN_QUALIFICATION: 1,
  DEVIS_ENVOYE: 1,
  DEVIS_REFUSE: 1,
  ACCEPTEE: 2,
  AFFECTEE: 2,
  EN_COURS: 2,
  PREUVES_ENVOYEES: 2,
  EN_LITIGE: 2,
  VALIDEE: 3,
  FACTUREE: 3,
  CLOTUREE: ETAPES.length,
  ANNULEE: null,
}

export function etapesSuivi(statut: Statut): EtapeSuivi[] | null {
  const rang = RANGS[statut]
  if (rang === null) return null
  return ETAPES.map(({ libelle, teinte }, i) => ({
    libelle,
    teinte,
    etat: i < rang ? 'faite' : i === rang ? 'actuelle' : 'a_venir',
  }))
}
