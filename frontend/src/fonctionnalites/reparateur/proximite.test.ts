import { describe, expect, it } from 'vitest'

import { distanceMission, pointMission, precisionDuChoix } from './proximite'

const lieu = {
  entreprise_nom: 'Maquis',
  adresse: null,
  latitude: 5.36,
  longitude: -3.97,
  contact_nom: null,
  contact_telephone: null,
  lien_carte: null,
}

describe('proximité d’une mission', () => {
  it('lit le point GPS du client, s’il existe', () => {
    expect(pointMission({ lieu })).toEqual({ latitude: 5.36, longitude: -3.97 })
    expect(pointMission({ lieu: null })).toBeUndefined()
    expect(pointMission({ lieu: { ...lieu, latitude: null } })).toBeUndefined()
  })

  it('mesure la distance de Yopougon à Cocody, à vol d’oiseau', () => {
    const km = distanceMission({ latitude: 5.3364, longitude: -4.089 }, { lieu })
    expect(km).toBeGreaterThan(13)
    expect(km).toBeLessThan(14)
    expect(distanceMission(null, { lieu })).toBeUndefined()
    expect(distanceMission({ latitude: 5.3, longitude: -4 }, { lieu: null })).toBeUndefined()
  })

  it('ne garde la précision du GPS que si l’épingle n’a pas bougé', () => {
    const gps = { statut: 'ok', lat: 5.3364, lng: -4.089, precision_m: 20, source: 'gps', horodatage: 0 } as const
    expect(precisionDuChoix(gps, { latitude: 5.3364, longitude: -4.089 })).toBe(20)
    expect(precisionDuChoix(gps, { latitude: 5.34, longitude: -4.089 })).toBeNull()
    expect(precisionDuChoix({ statut: 'idle' }, { latitude: 5.34, longitude: -4.089 })).toBeNull()
  })
})
