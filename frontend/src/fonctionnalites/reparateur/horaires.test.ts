import { describe, expect, it } from 'vitest'

import type { Plage } from '@/api/profil-prestataire'

import {
  formaterHeure,
  joursInvalides,
  plusieursPlages,
  resumerHoraires,
  semaineDeBureau,
  semaineVide,
  versPlages,
  versSemaine,
} from './horaires'

const bureau: Plage[] = [
  { jour: 'lun', debut: '08:00', fin: '18:00' },
  { jour: 'mar', debut: '08:00', fin: '18:00' },
  { jour: 'mer', debut: '08:00', fin: '18:00' },
  { jour: 'jeu', debut: '08:00', fin: '18:00' },
  { jour: 'ven', debut: '08:00', fin: '18:00' },
]

describe('horaires', () => {
  it('fait l’aller-retour plages → semaine → plages', () => {
    const plages: Plage[] = [...bureau, { jour: 'sam', debut: '08:00', fin: '14:00' }]
    expect(versPlages(versSemaine(plages))).toEqual(plages)
  })

  it('omet les jours fermés et garde l’ordre lundi → dimanche', () => {
    const semaine = semaineVide()
    semaine.dim = { ouvert: true, debut: '09:00', fin: '12:00' }
    semaine.mer = { ouvert: true, debut: '07:30', fin: '17:00' }
    expect(versPlages(semaine)).toEqual([
      { jour: 'mer', debut: '07:30', fin: '17:00' },
      { jour: 'dim', debut: '09:00', fin: '12:00' },
    ])
  })

  it('fusionne deux plages du même jour et le signale', () => {
    const plages: Plage[] = [
      { jour: 'lun', debut: '08:00', fin: '12:00' },
      { jour: 'lun', debut: '14:00', fin: '18:00' },
    ]
    expect(plusieursPlages(plages)).toBe(true)
    expect(plusieursPlages(bureau)).toBe(false)
    expect(versSemaine(plages).lun).toEqual({ ouvert: true, debut: '08:00', fin: '18:00' })
  })

  it('refuse une fin avant le début, seulement pour les jours ouverts', () => {
    const semaine = semaineVide()
    semaine.lun = { ouvert: true, debut: '18:00', fin: '08:00' }
    semaine.mar = { ouvert: true, debut: '08:00', fin: '08:00' }
    semaine.mer = { ouvert: false, debut: '18:00', fin: '08:00' }
    semaine.jeu = { ouvert: true, debut: '', fin: '12:00' }
    expect(joursInvalides(semaine)).toEqual(['lun', 'mar', 'jeu'])
    expect(joursInvalides(semaineDeBureau())).toEqual([])
  })

  it('propose le raccourci Lun–Ven 8 h–18 h', () => {
    expect(versPlages(semaineDeBureau())).toEqual(bureau)
  })

  it('formate les heures à la française', () => {
    expect(formaterHeure('08:00')).toBe('8 h')
    expect(formaterHeure('13:30')).toBe('13 h 30')
  })

  it('résume en regroupant les jours consécutifs aux mêmes heures', () => {
    expect(resumerHoraires([...bureau, { jour: 'sam', debut: '08:00', fin: '14:00' }])).toEqual([
      { jours: 'Lun – Ven', heures: '8 h – 18 h' },
      { jours: 'Sam', heures: '8 h – 14 h' },
    ])
    expect(
      resumerHoraires([
        { jour: 'lun', debut: '08:00', fin: '18:00' },
        { jour: 'mer', debut: '08:00', fin: '18:00' },
      ]),
    ).toEqual([
      { jours: 'Lun', heures: '8 h – 18 h' },
      { jours: 'Mer', heures: '8 h – 18 h' },
    ])
    expect(resumerHoraires([])).toEqual([])
  })
})
