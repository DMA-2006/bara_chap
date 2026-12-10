import { describe, expect, it } from 'vitest'

import { creneauParDefaut, creneauValide, depuisCreneau, versCreneau } from './creneau'

describe('créneaux', () => {
  it('écrit l’heure d’Abidjan telle quelle en UTC', () => {
    expect(versCreneau({ jour: '2026-12-12', heure: '14:30', dureeHeures: 4 })).toEqual({
      creneau_debut: '2026-12-12T14:30:00.000Z',
      creneau_fin: '2026-12-12T18:30:00.000Z',
    })
  })

  it('propose le lendemain à 9 h et relit un créneau existant', () => {
    expect(creneauParDefaut(new Date('2026-12-31T22:00:00Z'))).toEqual({
      jour: '2027-01-01',
      heure: '09:00',
      dureeHeures: 2,
    })
    expect(depuisCreneau('2026-12-12T08:00:00Z', '2026-12-12T16:00:00Z')).toEqual({
      jour: '2026-12-12',
      heure: '08:00',
      dureeHeures: 8,
    })
  })

  it('refuse un créneau passé ou mal saisi', () => {
    const maintenant = new Date('2026-12-10T12:00:00Z')
    expect(creneauValide({ jour: '2026-12-10', heure: '09:00', dureeHeures: 2 }, maintenant)).toBe(false)
    expect(creneauValide({ jour: '2026-12-10', heure: '11:00', dureeHeures: 2 }, maintenant)).toBe(true)
    expect(creneauValide({ jour: '', heure: '09:00', dureeHeures: 2 }, maintenant)).toBe(false)
  })
})
