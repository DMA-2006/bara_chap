import { expect, it } from 'vitest'

import { axesProfil, moisEtRecord, tauxReponse, titreProchaine } from './activite'

it('titre la carte de mission selon son créneau et son état', () => {
  const mission = {
    etat: 'affectee',
    creneau_debut: '2026-12-14T09:00:00Z',
    creneau_fin: '2026-12-14T11:00:00Z',
  } as const
  expect(titreProchaine(mission, new Date('2026-12-12T08:00:00Z'))).toBe('Prochaine mission')
  expect(titreProchaine(mission, new Date('2026-12-14T18:00:00Z'))).toBe('Aujourd’hui')
  expect(titreProchaine(mission, new Date('2026-12-16T08:00:00Z'))).toBe('En retard')
  expect(titreProchaine({ ...mission, etat: 'en_cours' }, new Date('2026-12-16T08:00:00Z'))).toBe('Mission en cours')
})

it('compare le mois en cours au meilleur des six derniers mois', () => {
  const serie = (missions: number, gains: number) => ({ mois: '2026-12', missions, gains })
  expect(
    moisEtRecord({
      series: [serie(4, 60000), serie(1, 8000)],
      missions_en_cours: 0,
      missions_terminees: 5,
      gains_total: 68000,
    }),
  ).toEqual({
    missions: 1,
    gains: 8000,
    recordMissions: 4,
    recordGains: 60000,
  })
  expect(moisEtRecord(null)).toEqual({ missions: 0, gains: 0, recordMissions: 0, recordGains: 0 })
})

it('mesure chaque axe du profil entre 0 et 1', () => {
  const axes = axesProfil({
    a_photo: true,
    horaires: [
      { jour: 'lun', debut: '08:00', fin: '12:00' },
      { jour: 'lun', debut: '14:00', fin: '18:00' },
      { jour: 'mar', debut: '08:00', fin: '18:00' },
    ],
    realisations: [{ id: 'a', legende: null, cree_le: '2026-12-01T00:00:00Z' }],
    badges: ['photo', 'telephone', 'valide'],
    disponible: false,
    communes: ['cocody', 'yopougon'],
  })
  expect(axes.map((a) => [a.libelle, Math.round(a.part * 100), a.valeur])).toEqual([
    ['Photo', 100, 'Oui'],
    ['Horaires', 29, '2 j/7'],
    ['Réalisations', 8, '1/12'],
    ['Badges', 60, '3/5'],
    ['Disponible', 0, 'Non'],
    ['Zones', 15, '2 communes'],
  ])
})

it('calcule le taux de réponse aux demandes de prix', () => {
  expect(tauxReponse([])).toBeNull()
  expect(
    tauxReponse([{ statut: 'sollicitee' }, { statut: 'proposee' }, { statut: 'declinee' }, { statut: 'retenue' }]),
  ).toEqual({
    repondues: 3,
    total: 4,
  })
})
