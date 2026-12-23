import { describe, expect, it } from 'vitest'

import { grouperParJour, heure, titreDuJour } from './jours'

const MAINTENANT = new Date('2026-12-22T15:00:00Z')

describe('titreDuJour', () => {
  it('dit Aujourd’hui, Hier, puis la date', () => {
    expect(titreDuJour('2026-12-22T08:00:00Z', MAINTENANT)).toBe('Aujourd’hui')
    expect(titreDuJour('2026-12-21T23:59:00Z', MAINTENANT)).toBe('Hier')
    expect(titreDuJour('2026-12-15T10:00:00Z', MAINTENANT)).toBe('Mardi 15 décembre')
    expect(titreDuJour('2025-12-15T10:00:00Z', MAINTENANT)).toBe('Lundi 15 décembre 2025')
  })
})

describe('grouperParJour', () => {
  it('garde l’ordre et regroupe les jours qui se suivent', () => {
    const dates = ['2026-12-22T12:03:00Z', '2026-12-22T11:56:00Z', '2026-12-21T18:16:00Z']
    const groupes = grouperParJour(dates, (d) => d, MAINTENANT)
    expect(groupes.map((g) => [g.titre, g.elements.length])).toEqual([
      ['Aujourd’hui', 2],
      ['Hier', 1],
    ])
  })
})

describe('heure', () => {
  it('donne l’heure à Abidjan', () => {
    expect(heure('2026-12-22T12:03:00Z')).toBe('12:03')
  })
})
