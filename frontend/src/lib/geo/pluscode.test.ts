import { describe, expect, it } from 'vitest'

import { plusCode, plusCodeAffiche, plusCodeCourt } from './pluscode'

describe('Plus Code', () => {
  // Valeurs de référence du jeu de tests officiel (open-location-code, test_data/encoding.csv).
  it.each([
    [20.3700625, 2.7821875, '7FG49QCJ+2V'],
    [47.0000625, 8.0000625, '8FVC2222+22'],
    [-41.2730625, 174.7859375, '4VCPPQGP+Q9'],
    // 62G20000+ à 4 caractères : le même point, prolongé à 10.
    [0.5, -179.5, '62G2GG22+22'],
  ])('encode (%f, %f) en %s', (lat, lng, attendu) => {
    expect(plusCode(lat, lng)).toBe(attendu)
  })

  it('gère les bords : pôle Nord, longitude au-delà de 180°', () => {
    expect(plusCode(90, 1)).toBe(plusCode(89.99999, 1))
    expect(plusCode(10, 190)).toBe(plusCode(10, -170))
    expect(() => plusCode(Number.NaN, 0)).toThrow(RangeError)
  })

  it('donne un code abidjanais court, à lire avec la commune', () => {
    const complet = plusCode(5.3364, -4.089)
    expect(complet).toBe('6CQQ8WP6+HC')
    expect(plusCodeCourt(5.3364, -4.089)).toBe(complet.slice(4))
    expect(plusCodeAffiche(5.3364, -4.089, 'Yopougon')).toBe(`${complet.slice(4)} Yopougon`)
    expect(plusCodeAffiche(5.3364, -4.089)).toBe(complet.slice(4))
  })

  it('deux points à ≈ 14 m l’un de l’autre ont deux codes différents', () => {
    expect(plusCode(5.3364, -4.089)).not.toBe(plusCode(5.3366, -4.089))
  })
})
