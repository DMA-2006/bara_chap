import { describe, expect, it } from 'vitest'

import { resultatDetection } from './detection-commune'

const COCODY = { commune: 'cocody', libelle: 'Cocody' } as const

describe('resultatDetection', () => {
  it('attend tant qu’aucune position n’est connue', () => {
    expect(resultatDetection({ commune: null, libelle: null, dansLePays: null, chargement: false }, true)).toEqual({
      statut: 'attente',
    })
  })

  it('attend la réponse du back quand le réseau est là', () => {
    expect(resultatDetection({ ...COCODY, dansLePays: null, chargement: true }, true)).toEqual({ statut: 'attente' })
  })

  it('applique la commune confirmée par le back', () => {
    expect(resultatDetection({ ...COCODY, dansLePays: true, chargement: false }, true)).toEqual({
      statut: 'trouvee',
      ...COCODY,
    })
  })

  it('prend le calcul local sans réseau, ou si le back n’a pas répondu', () => {
    expect(resultatDetection({ ...COCODY, dansLePays: null, chargement: true }, false)).toMatchObject({
      statut: 'trouvee',
    })
    expect(resultatDetection({ ...COCODY, dansLePays: null, chargement: false }, true)).toMatchObject({
      statut: 'trouvee',
    })
  })

  it('refuse un point hors de Côte d’Ivoire', () => {
    expect(resultatDetection({ ...COCODY, dansLePays: false, chargement: false }, true)).toEqual({
      statut: 'hors_pays',
    })
  })
})
