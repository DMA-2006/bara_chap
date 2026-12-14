import { describe, expect, it } from 'vitest'

import { libelleMois, nomMois, serie } from '@/api/activite-equipe'

import { compte, grouperParPeriode, periode } from './tableau'

const MAINTENANT = new Date('2026-12-12T15:00:00Z')

describe('tableau de bord de l’équipe', () => {
  it('range une date : aujourd’hui, cette semaine, plus tôt (heure d’Abidjan = UTC)', () => {
    expect(periode('2026-12-12T00:05:00Z', MAINTENANT)).toBe('aujourdhui')
    expect(periode('2026-12-11T23:59:00Z', MAINTENANT)).toBe('semaine')
    expect(periode('2026-12-06T08:00:00Z', MAINTENANT)).toBe('semaine')
    expect(periode('2026-12-05T08:00:00Z', MAINTENANT)).toBe('avant')
  })

  it('groupe sans période vide, dans l’ordre', () => {
    const groupes = grouperParPeriode(
      [{ d: '2026-12-12T10:00:00Z' }, { d: '2026-11-01T10:00:00Z' }, { d: '2026-12-12T09:00:00Z' }],
      (e) => e.d,
      MAINTENANT,
    )
    expect(groupes.map((g) => [g.periode, g.elements.length])).toEqual([
      ['aujourdhui', 2],
      ['avant', 1],
    ])
  })

  it('signale une liste coupée au plafond du back', () => {
    expect(compte(undefined, 100)).toBe('…')
    expect(compte(3, 100)).toBe('3')
    expect(compte(100, 100)).toBe('100+')
  })

  it('met les mois en libellés courts pour le graphique', () => {
    expect(libelleMois('2026-12')).toBe('déc.')
    expect(nomMois('2026-08')).toBe('août')
    expect(
      serie(
        [
          { mois: '2026-11', demandes_creees: 2, interventions_terminees: 1, volume: 50_000 },
          { mois: '2026-12', demandes_creees: 7, interventions_terminees: 1, volume: 127_000 },
        ],
        'volume',
      ),
    ).toEqual([
      { libelle: 'nov.', valeur: 50_000 },
      { libelle: 'déc.', valeur: 127_000 },
    ])
  })
})
