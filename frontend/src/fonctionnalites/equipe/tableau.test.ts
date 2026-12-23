import { describe, expect, it } from 'vitest'

import { libelleMois, nomMois, serie } from '@/api/activite-equipe'

import { compte, ecartIndicateur, formaterMesure, grouperParPeriode, libelleCourt, objectif, periode } from './tableau'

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

describe('indicateurs du mois', () => {
  it('formate une mesure dans son unité', () => {
    expect(formaterMesure(355, 'pour_mille')).toBe('35,5\u00a0%')
    expect(formaterMesure(6.7, 'minutes')).toBe('6,7\u00a0min')
    expect(formaterMesure(13, 'nombre')).toBe('13')
    expect(objectif({ cible: 30, sens: 'moins_de', unite: 'minutes' })).toBe('Objectif : moins de 30\u00a0min')
    expect(libelleCourt({ cle: 'delai_devis', libelle: 'long' })).toBe('Délai du devis')
    expect(libelleCourt({ cle: 'inconnu', libelle: 'Libellé du back' })).toBe('Libellé du back')
  })
})

describe('écart à l’objectif, en mots', () => {
  const base = { atteint: false, unite: 'nombre' as const, sens: 'au_moins' as const }

  it('dit ce qui manque pour un « au moins »', () => {
    expect(ecartIndicateur({ ...base, valeur: 14, cible: 60 })).toBe('Encore 46')
  })

  it('dit le dépassement pour un « au plus »', () => {
    expect(ecartIndicateur({ ...base, sens: 'moins_de', unite: 'minutes', valeur: 42, cible: 30 })).toBe(
      '12\u00a0min de trop',
    )
  })

  it('compte les pourcentages en points', () => {
    expect(ecartIndicateur({ ...base, unite: 'pour_mille', valeur: 235, cible: 300 })).toBe('Encore 6,5\u00a0pts')
  })

  it('« Atteint », ou rien sans donnée', () => {
    expect(ecartIndicateur({ ...base, atteint: true, valeur: 80, cible: 60 })).toBe('Atteint')
    expect(ecartIndicateur({ ...base, atteint: null, valeur: null, cible: 60 })).toBeNull()
  })
})
