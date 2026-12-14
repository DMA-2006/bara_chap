import { describe, expect, it } from 'vitest'

import type { Opportunite } from '@/api/opportunites'

import {
  FILTRES_VIDES,
  filtresActifs,
  filtrerOpportunites,
  grouperParCommune,
  ilYa,
  libelleDistance,
  normaliser,
  trierParDistance,
  valeursPresentes,
} from './filtres-opportunites'

const base: Opportunite = {
  id: '1',
  reference: 'DEM-0001',
  metier: 'plomberie',
  description: 'Fuite sous l’évier de la cuisine',
  commune: 'yopougon',
  urgence: 'normale',
  cree_le: '2026-12-12T08:00:00Z',
  deja_interesse: false,
  distance_km: 1.2,
}

const liste: Opportunite[] = [
  base,
  { ...base, id: '2', reference: 'DEM-0002', metier: 'electricite', description: 'Prise grillée', urgence: 'urgente' },
  {
    ...base,
    id: '3',
    reference: 'DEM-0003',
    commune: 'cocody',
    description: 'Chauffe-eau en panne',
    urgence: 'critique',
  },
]

const ids = (l: Opportunite[]) => l.map((o) => o.id)

describe('filtres des opportunités', () => {
  it('ne filtre rien sans critère', () => {
    expect(filtresActifs(FILTRES_VIDES)).toBe(false)
    expect(ids(filtrerOpportunites(liste, FILTRES_VIDES))).toEqual(['1', '2', '3'])
  })

  it('cherche sans accents ni casse, chaque mot devant apparaître', () => {
    expect(ids(filtrerOpportunites(liste, { ...FILTRES_VIDES, texte: 'EVIER cuisine' }))).toEqual(['1'])
    expect(ids(filtrerOpportunites(liste, { ...FILTRES_VIDES, texte: 'évier salon' }))).toEqual([])
    // Le libellé du métier et de la commune comptent aussi.
    expect(ids(filtrerOpportunites(liste, { ...FILTRES_VIDES, texte: 'électricité' }))).toEqual(['2'])
    expect(ids(filtrerOpportunites(liste, { ...FILTRES_VIDES, texte: 'cocody' }))).toEqual(['3'])
    expect(ids(filtrerOpportunites(liste, { ...FILTRES_VIDES, texte: 'dem-0002' }))).toEqual(['2'])
  })

  it('combine les puces : OU dans une famille, ET entre familles', () => {
    expect(ids(filtrerOpportunites(liste, { ...FILTRES_VIDES, urgences: ['urgente', 'critique'] }))).toEqual(['2', '3'])
    expect(
      ids(filtrerOpportunites(liste, { ...FILTRES_VIDES, urgences: ['urgente', 'critique'], metiers: ['plomberie'] })),
    ).toEqual(['3'])
    expect(ids(filtrerOpportunites(liste, { ...FILTRES_VIDES, communes: ['yopougon'] }))).toEqual(['1', '2'])
    expect(filtresActifs({ ...FILTRES_VIDES, communes: ['yopougon'] })).toBe(true)
  })

  it('ne propose que les valeurs présentes', () => {
    expect(valeursPresentes(liste, 'metier')).toEqual(['plomberie', 'electricite'])
    expect(valeursPresentes(liste, 'commune')).toEqual(['yopougon', 'cocody'])
  })

  it('normalise les apostrophes et accents', () => {
    expect(normaliser('  L’Évier ')).toBe('l evier')
  })

  it('dit depuis quand le besoin est publié', () => {
    const maintenant = new Date('2026-12-12T12:00:00Z')
    expect(ilYa('2026-12-12T11:59:40Z', maintenant)).toBe('à l’instant')
    expect(ilYa('2026-12-12T11:48:00Z', maintenant)).toBe('il y a 12 min')
    expect(ilYa('2026-12-12T09:00:00Z', maintenant)).toBe('il y a 3 h')
    expect(ilYa('2026-12-11T10:00:00Z', maintenant)).toBe('hier')
    expect(ilYa('2026-12-08T10:00:00Z', maintenant)).toBe('il y a 4 j')
  })

  it('trie du plus proche au plus loin, puis du plus récent ; distance inconnue en dernier', () => {
    const melange: Opportunite[] = [
      { ...base, id: 'loin', distance_km: 8.4 },
      { ...base, id: 'inconnu', distance_km: null },
      { ...base, id: 'pres-ancien', distance_km: 0.6, cree_le: '2026-12-10T08:00:00Z' },
      { ...base, id: 'pres-recent', distance_km: 0.6, cree_le: '2026-12-12T09:00:00Z' },
    ]
    expect(ids(trierParDistance(melange))).toEqual(['pres-recent', 'pres-ancien', 'loin', 'inconnu'])
    expect(ids(filtrerOpportunites(melange, FILTRES_VIDES))).toEqual(['pres-recent', 'pres-ancien', 'loin', 'inconnu'])
    // La liste d'origine n'est pas modifiée.
    expect(melange[0]?.id).toBe('loin')
  })

  it('borne la distance avec le rayon, et écarte les distances inconnues', () => {
    const melange: Opportunite[] = [
      { ...base, id: 'a', distance_km: 1.9 },
      { ...base, id: 'b', distance_km: 2 },
      { ...base, id: 'c', distance_km: 4.8 },
      { ...base, id: 'd', distance_km: null },
    ]
    expect(ids(filtrerOpportunites(melange, { ...FILTRES_VIDES, rayonKm: 2 }))).toEqual(['a', 'b'])
    expect(ids(filtrerOpportunites(melange, { ...FILTRES_VIDES, rayonKm: 5 }))).toEqual(['a', 'b', 'c'])
    expect(filtresActifs({ ...FILTRES_VIDES, rayonKm: 5 })).toBe(true)
  })

  it('écrit la distance comme on la dit', () => {
    expect(libelleDistance(1.2)).toBe('à 1,2 km')
    expect(libelleDistance(3)).toBe('à 3 km')
    expect(libelleDistance(0.4)).toBe('à 400 m')
    expect(libelleDistance(0)).toBe('à 50 m')
    expect(libelleDistance(14.6)).toBe('à 15 km')
    expect(libelleDistance(null)).toBeUndefined()
    expect(libelleDistance(-1)).toBeUndefined()
    expect(libelleDistance(Number.POSITIVE_INFINITY)).toBeUndefined()
  })

  it('regroupe par commune pour la carte, la plus proche d’abord', () => {
    const melange: Opportunite[] = [
      { ...base, id: 'c1', commune: 'cocody', distance_km: 9 },
      { ...base, id: 'y1', commune: 'yopougon', distance_km: 1 },
      { ...base, id: 'c2', commune: 'cocody', distance_km: 8 },
    ]
    expect(grouperParCommune(melange).map((g) => [g.commune, ids(g.opportunites)])).toEqual([
      ['yopougon', ['y1']],
      ['cocody', ['c2', 'c1']],
    ])
  })
})
