import { expect, it } from 'vitest'

import { titreProchaine } from './activite'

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
