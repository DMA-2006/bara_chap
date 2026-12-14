import { describe, expect, it } from 'vitest'

import type { Plage } from '@/api/annuaire'

import { formaterHeure, lignesHoraires, ouverture } from './horaires'

const SEMAINE: Plage[] = [
  ...(['lun', 'mar', 'mer', 'jeu', 'ven'] as const).map((jour) => ({ jour, debut: '08:00', fin: '18:00' })),
  { jour: 'sam', debut: '09:00', fin: '13:00' },
]

// Le 14 décembre 2026 est un lundi.
const lundi = (heure: string) => new Date(`2026-12-14T${heure}:00Z`)

describe('horaires', () => {
  it('écrit les heures simplement', () => {
    expect(formaterHeure('08:00')).toBe('8 h')
    expect(formaterHeure('13:30')).toBe('13 h 30')
  })

  it('regroupe les jours consécutifs aux mêmes heures', () => {
    expect(lignesHoraires(SEMAINE)).toEqual([
      { jours: 'Lun – Ven', heures: '8 h – 18 h', ferme: false },
      { jours: 'Sam', heures: '9 h – 13 h', ferme: false },
      { jours: 'Dim', heures: 'Fermé', ferme: true },
    ])
    expect(lignesHoraires([])).toEqual([])
  })

  it('met plusieurs plages d’un même jour sur une ligne', () => {
    const coupure: Plage[] = [
      { jour: 'lun', debut: '14:00', fin: '18:00' },
      { jour: 'lun', debut: '08:00', fin: '12:00' },
    ]
    expect(lignesHoraires(coupure)[0]).toEqual({ jours: 'Lun', heures: '8 h – 12 h, 14 h – 18 h', ferme: false })
  })

  it('dit si c’est ouvert maintenant, jusqu’à quand', () => {
    expect(ouverture(SEMAINE, lundi('10:15'))).toEqual({ etat: 'ouvert', jusqua: '18 h' })
    // La fin est exclue : à 18 h pile, c'est fermé.
    expect(ouverture(SEMAINE, lundi('18:00'))).toEqual({ etat: 'ferme', prochaine: 'demain à 8 h' })
  })

  it('annonce la prochaine ouverture', () => {
    expect(ouverture(SEMAINE, lundi('06:30'))).toEqual({ etat: 'ferme', prochaine: 'à 8 h' })
    // Samedi 19 décembre, 14 h : prochaine ouverture lundi.
    expect(ouverture(SEMAINE, new Date('2026-12-19T14:00:00Z'))).toEqual({ etat: 'ferme', prochaine: 'lundi à 8 h' })
    expect(ouverture([], lundi('10:00'))).toEqual({ etat: 'inconnu' })
  })
})
