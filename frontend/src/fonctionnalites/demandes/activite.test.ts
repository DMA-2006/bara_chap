import { describe, expect, it } from 'vitest'

import type { Demande } from '@/api/demandes'

import { montant, periode, regrouperParPeriode } from './activite'

const MAINTENANT = new Date('2026-12-12T10:00:00Z')
const demande = (id: string, cree_le: string) => ({ id, cree_le }) as Demande

describe('activité récente', () => {
  it('nomme la période de chaque date', () => {
    expect(periode('2026-12-12T00:30:00Z', MAINTENANT)).toBe('Aujourd’hui')
    expect(periode('2026-12-11T23:59:00Z', MAINTENANT)).toBe('Hier')
    expect(periode('2026-12-07T09:00:00Z', MAINTENANT)).toBe('Cette semaine')
    expect(periode('2026-11-20T09:00:00Z', MAINTENANT)).toBe('Ce mois-ci')
    expect(periode('2026-09-01T09:00:00Z', MAINTENANT)).toBe('Plus tôt')
  })

  it('regroupe les plus récentes d’abord', () => {
    const groupes = regrouperParPeriode(
      [
        demande('a', '2026-12-01T09:00:00Z'),
        demande('b', '2026-12-12T08:00:00Z'),
        demande('c', '2026-12-12T09:00:00Z'),
        demande('d', '2026-12-11T09:00:00Z'),
      ],
      MAINTENANT,
    )
    expect(groupes.map((g) => [g.periode, g.demandes.map((d) => d.id)])).toEqual([
      ['Aujourd’hui', ['c', 'b']],
      ['Hier', ['d']],
      ['Ce mois-ci', ['a']],
    ])
  })

  it('formate les montants en francs', () => {
    expect(montant(48000)).toMatch(/^48\s000\sF$/)
  })
})
