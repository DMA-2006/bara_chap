import { describe, expect, it } from 'vitest'

import { type DevisClient, statutAffiche } from './devis-client'

const devis = (statut: DevisClient['statut']) => ({ statut }) as DevisClient

describe('statutAffiche', () => {
  it('montre « devis accepté » tant que l’acompte n’est pas reçu', () => {
    expect(statutAffiche('DEVIS_ENVOYE', [devis('accepte')])).toBe('ACCEPTEE')
  })

  it('garde « devis à examiner » si un devis attend une réponse', () => {
    expect(statutAffiche('DEVIS_ENVOYE', [devis('envoye')])).toBe('DEVIS_ENVOYE')
    // Un travail en plus à accepter, alors que le devis initial l'est déjà.
    expect(statutAffiche('DEVIS_ENVOYE', [devis('accepte'), devis('envoye')])).toBe('DEVIS_ENVOYE')
    expect(statutAffiche('EN_COURS', [devis('accepte')])).toBe('EN_COURS')
  })
})
