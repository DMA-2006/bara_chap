import { describe, expect, it } from 'vitest'

import {
  aDistance,
  cap,
  deplacer,
  distanceKm,
  formaterDistance,
  normaliserAngle,
  pointCardinal,
  versLe,
} from './distance'

const YOPOUGON = { latitude: 5.34, longitude: -4.085 }
const COCODY = { latitude: 5.36, longitude: -3.98 }
const BOUAKE = { latitude: 7.69, longitude: -5.03 }

describe('distance', () => {
  it('mesure à vol d’oiseau (Haversine)', () => {
    expect(distanceKm(YOPOUGON, YOPOUGON)).toBe(0)
    // Mêmes centres que le back (referentiel.py) : Yopougon → Cocody ≈ 11,9 km.
    expect(distanceKm(YOPOUGON, COCODY)).toBeCloseTo(11.87, 1)
    expect(distanceKm(YOPOUGON, BOUAKE)).toBeGreaterThan(270)
    expect(distanceKm(YOPOUGON, BOUAKE)).toBeLessThan(285)
    // Symétrique.
    expect(distanceKm(COCODY, YOPOUGON)).toBeCloseTo(distanceKm(YOPOUGON, COCODY), 9)
  })

  it('donne le cap depuis le nord, dans le sens des aiguilles d’une montre', () => {
    const o = { latitude: 5.3, longitude: -4 }
    expect(cap(o, { latitude: 5.4, longitude: -4 })).toBeCloseTo(0, 5)
    expect(cap(o, { latitude: 5.3, longitude: -3.9 })).toBeCloseTo(90, 0)
    expect(cap(o, { latitude: 5.2, longitude: -4 })).toBeCloseTo(180, 5)
    expect(cap(o, { latitude: 5.3, longitude: -4.1 })).toBeCloseTo(270, 0)
    // Cocody est à l'est-nord-est de Yopougon.
    expect(cap(YOPOUGON, COCODY)).toBeGreaterThan(70)
    expect(cap(YOPOUGON, COCODY)).toBeLessThan(85)
  })

  it('retrouve le point de départ : deplacer puis distance et cap', () => {
    for (const [c, km] of [
      [0, 1],
      [45, 2.5],
      [200, 0.8],
      [315, 12],
    ] as const) {
      const arrivee = deplacer(YOPOUGON, c, km)
      expect(distanceKm(YOPOUGON, arrivee)).toBeCloseTo(km, 6)
      expect(cap(YOPOUGON, arrivee)).toBeCloseTo(c, 3)
    }
  })

  it('normalise les angles', () => {
    expect(normaliserAngle(-90)).toBe(270)
    expect(normaliserAngle(720)).toBe(0)
    expect(normaliserAngle(-360)).toBe(0)
    expect(normaliserAngle(45)).toBe(45)
  })

  it('écrit les distances simplement', () => {
    expect(formaterDistance(0)).toBe('50 m')
    expect(formaterDistance(0.0123)).toBe('50 m')
    expect(formaterDistance(0.448)).toBe('450 m')
    expect(formaterDistance(0.8)).toBe('800 m')
    expect(formaterDistance(0.996)).toBe('1 km')
    expect(formaterDistance(2.34)).toBe('2,3 km')
    expect(formaterDistance(9.96)).toBe('10 km')
    expect(formaterDistance(12.4)).toBe('12 km')
    expect(formaterDistance(-1)).toBe('')
    expect(aDistance(1.25)).toBe('à 1,3 km')
  })

  it('nomme la direction', () => {
    expect(pointCardinal(0)).toBe('nord')
    expect(pointCardinal(359)).toBe('nord')
    expect(pointCardinal(80)).toBe('est')
    expect(pointCardinal(225)).toBe('sud-ouest')
    expect(versLe(90)).toBe('Vers l’est')
    expect(versLe(270)).toBe('Vers l’ouest')
    expect(versLe(225)).toBe('Vers le sud-ouest')
  })
})
