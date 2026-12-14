import { describe, expect, it } from 'vitest'

import { deplacer } from '@/lib/geo/distance'

import { ecarter, placerSurRadar, rayonFinal, rayonKm, zoomPourRayon } from './placement'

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
    expect(placerSurRadar(VOUS, VOUS, 5).r).toBeCloseTo(0.16, 5)
    const dehors = placerSurRadar(VOUS, deplacer(VOUS, 45, 12), 5)
    expect(dehors.r).toBeCloseTo(0.9, 5)
    expect(dehors.dehors).toBe(true)
    expect(Math.hypot(dehors.x, dehors.y)).toBeCloseTo(0.9, 5)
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

  it('règle le zoom de la carte pour que le cercle couvre le rayon annoncé', () => {
    // À l'équateur, zoom 0 : 156 543 m par pixel.
    expect(zoomPourRayon(156.543_033_92 * 50, 0, 100)).toBeCloseTo(0, 6)
    // Deux fois plus loin : un niveau de zoom de moins.
    expect(zoomPourRayon(3, 5.3, 340) - zoomPourRayon(6, 5.3, 340)).toBeCloseTo(1, 6)
    expect(zoomPourRayon(0.001, 5.3, 340)).toBe(19)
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
      expect(Math.hypot(p!.x - q!.x, p!.y - q!.y)).toBeGreaterThanOrEqual(0.2)
    }
    expect(Math.hypot(b!.x, b!.y)).toBeCloseTo(place.r, 6)
  })
})
