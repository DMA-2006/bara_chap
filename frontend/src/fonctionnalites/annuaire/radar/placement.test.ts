import { describe, expect, it } from 'vitest'

import { deplacer } from '@/lib/geo/distance'

import {
  BORNES_RADAR,
  capDepuisId,
  ecarter,
  echelleRadar,
  placerPros,
  placerSurRadar,
  rayonFinal,
  rayonKm,
} from './placement'

const VOUS = { latitude: 5.3364, longitude: -4.089 }

describe('radar', () => {
  it('place un pro selon son cap réel : nord en haut, est à droite', () => {
    const nord = placerSurRadar(VOUS, deplacer(VOUS, 0, 2), 5)
    expect(nord.x).toBeCloseTo(0, 5)
    expect(nord.y).toBeLessThan(0)
    const est = placerSurRadar(VOUS, deplacer(VOUS, 90, 2), 5)
    expect(est.x).toBeGreaterThan(0)
    expect(est.y).toBeCloseTo(0, 3)
    const sudOuest = placerSurRadar(VOUS, deplacer(VOUS, 225, 2), 5)
    expect(sudOuest.x).toBeLessThan(0)
    expect(sudOuest.y).toBeGreaterThan(0)
    expect(sudOuest.cap).toBeCloseTo(225, 2)
  })

  it('met la distance à l’échelle du rayon affiché, sans cacher ni déborder', () => {
    const pres = placerSurRadar(VOUS, deplacer(VOUS, 45, 1), 5)
    const loin = placerSurRadar(VOUS, deplacer(VOUS, 45, 4), 5)
    expect(loin.r).toBeGreaterThan(pres.r)
    // Le même pro se rapproche du centre quand le rayon s'élargit.
    expect(placerSurRadar(VOUS, deplacer(VOUS, 45, 4), 10).r).toBeLessThan(loin.r)
    expect(placerSurRadar(VOUS, VOUS, 5).r).toBeCloseTo(BORNES_RADAR.min, 5)
    const dehors = placerSurRadar(VOUS, deplacer(VOUS, 45, 12), 5)
    expect(dehors.r).toBeCloseTo(BORNES_RADAR.max, 5)
    expect(dehors.dehors).toBe(true)
    expect(Math.hypot(dehors.x, dehors.y)).toBeCloseTo(BORNES_RADAR.max, 5)
  })

  it('choisit le plus petit rayon utile (5 km au moins)', () => {
    expect(rayonFinal([0.4, 0.9, 2])).toBe('5')
    expect(rayonFinal([0.4, 6, 8])).toBe('10')
    expect(rayonFinal([0.4, 6, 25])).toBe('ville')
    // Moins de 3 pros en tout : il suffit de les avoir tous.
    expect(rayonFinal([7])).toBe('10')
    expect(rayonFinal([])).toBe('ville')
    expect(rayonFinal([null, null])).toBe('ville')
    expect(rayonKm('ville')).toBe(30)
  })

  it('donne au cercle une échelle ronde, juste assez grande pour « toute la ville »', () => {
    expect(echelleRadar('5', [0.4, 2])).toBe(5)
    expect(echelleRadar('10', [0.4, 8])).toBe(10)
    // Le plus loin à 17 km : un cercle de 20 km, pas de 30.
    expect(echelleRadar('ville', [1.4, 11, 12, 17])).toBe(20)
    expect(echelleRadar('ville', [1.4, 2])).toBe(3)
    // Au-delà de la ville, on ignore ; rien de connu : la ville entière.
    expect(echelleRadar('ville', [1, 80])).toBe(2)
    expect(echelleRadar('ville', [null])).toBe(1)
    expect(echelleRadar('ville', [29])).toBe(30)
  })

  it('écarte deux pros du même endroit sans changer leur distance', () => {
    const place = placerSurRadar(VOUS, deplacer(VOUS, 60, 3), 5)
    const [a, b, c] = ecarter([place, place, place])
    expect(a).toEqual(place)
    for (const [p, q] of [
      [a, b],
      [b, c],
      [a, c],
    ] as const) {
      expect(Math.hypot(p!.x - q!.x, p!.y - q!.y)).toBeGreaterThanOrEqual(0.3)
    }
    expect(Math.hypot(b!.x, b!.y)).toBeCloseTo(place.r, 6)
    expect(b!.cap).toBe(place.cap)
  })

  it('place chaque pro, avec ou sans position, toujours dans le cercle', () => {
    const pros = [
      { id: 'a', distance_km: 0.8, position_approx: deplacer(VOUS, 10, 0.8) },
      { id: 'b', distance_km: 2.4, position_approx: deplacer(VOUS, 120, 2.4) },
      { id: 'c', distance_km: 4.1, position_approx: null },
      { id: 'd', distance_km: null },
    ]
    const places = placerPros(VOUS, pros, 5)
    expect(places.size).toBe(4)
    for (const p of places.values()) {
      expect(p.r).toBeGreaterThanOrEqual(BORNES_RADAR.min - 1e-9)
      expect(p.r).toBeLessThanOrEqual(BORNES_RADAR.max + 1e-9)
    }
    expect(places.get('a')!.r).toBeLessThan(places.get('b')!.r)
    // Sans position : un cap stable, tiré de l'identifiant.
    expect(places.get('c')!.cap).toBe(capDepuisId('c'))
    expect(placerPros(VOUS, pros, 5).get('c')).toEqual(places.get('c'))
    expect(places.get('d')!.r).toBeCloseTo(BORNES_RADAR.max, 6)
  })
})
