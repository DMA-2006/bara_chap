import { describe, expect, it } from 'vitest'

import { etapesSuivi, LIBELLES_ETAPES } from './etapes-suivi'

const etats = (statut: Parameters<typeof etapesSuivi>[0]) => etapesSuivi(statut)?.map((e) => e.etat)

describe('etapesSuivi', () => {
  it('suit quatre étapes simples', () => {
    expect(LIBELLES_ETAPES).toEqual(['Exposée', 'Devis', 'Intervention', 'Terminé'])
  })

  it('place une demande reçue à la première étape', () => {
    expect(etats('NOUVELLE')).toEqual(['actuelle', 'a_venir', 'a_venir', 'a_venir'])
  })

  it('place un devis à examiner à l’étape Devis', () => {
    expect(etats('DEVIS_ENVOYE')).toEqual(['faite', 'actuelle', 'a_venir', 'a_venir'])
  })

  it('montre l’intervention après le devis', () => {
    expect(etats('EN_COURS')).toEqual(['faite', 'faite', 'actuelle', 'a_venir'])
    expect(etats('AFFECTEE')).toEqual(['faite', 'faite', 'actuelle', 'a_venir'])
  })

  it('coche toutes les étapes d’une demande clôturée', () => {
    expect(etats('CLOTUREE')).toEqual(['faite', 'faite', 'faite', 'faite'])
  })

  it('ne propose pas de frise pour une demande annulée', () => {
    expect(etapesSuivi('ANNULEE')).toBeNull()
  })
})
