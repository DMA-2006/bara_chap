import { describe, expect, it } from 'vitest'

import {
  borner,
  cheminArc,
  cheminSecteur,
  decalage,
  fraction,
  pointsRadar,
  polaire,
  polygone,
  pourcentages,
  rayonRosace,
  segmentsDonut,
} from './geometrie'

describe('géométrie des graphiques', () => {
  it('borne et calcule une part sans jamais dépasser 0–1', () => {
    expect(borner(1.4)).toBe(1)
    expect(borner(-2)).toBe(0)
    expect(borner(Number.NaN)).toBe(0)
    expect(fraction(3, 12)).toBe(0.25)
    expect(fraction(20, 10)).toBe(1)
    expect(fraction(5, 0)).toBe(0)
    expect(fraction(5, -1)).toBe(0)
  })

  it('place 0° en haut et tourne dans le sens horaire', () => {
    expect(polaire(100, 100, 50, 0)).toEqual({ x: 100, y: 50 })
    expect(polaire(100, 100, 50, 90)).toEqual({ x: 150, y: 100 })
    expect(polaire(100, 100, 50, 180)).toEqual({ x: 100, y: 150 })
    expect(polaire(100, 100, 50, 270)).toEqual({ x: 50, y: 100 })
  })

  it('trace un arc, le grand arc au-delà de 180°, un tour complet en deux moitiés', () => {
    expect(cheminArc(100, 100, 50, -90, 90)).toBe('M50,100 A50,50 0 0 1 150,100')
    expect(cheminArc(100, 100, 50, -135, 135)).toContain(' 0 1 1 ')
    expect(cheminArc(100, 100, 50, 0, 360)).toBe('M100,50 A50,50 0 1 1 100,150 A50,50 0 1 1 100,50')
    expect(cheminArc(100, 100, 50, 30, 30)).toBe('')
  })

  it('trace une part de couronne, ou de tarte sans rayon intérieur', () => {
    expect(cheminSecteur(100, 100, 0, 50, 0, 90)).toBe('M100,100 L100,50 A50,50 0 0 1 150,100 Z')
    expect(cheminSecteur(100, 100, 20, 50, 0, 90)).toBe('M100,50 A50,50 0 0 1 150,100 L120,100 A20,20 0 0 0 100,80 Z')
    expect(cheminSecteur(100, 100, 50, 50, 0, 90)).toBe('')
  })

  it('découpe un donut en parts qui couvrent exactement le tour', () => {
    const parts = segmentsDonut([1, 1, 2])
    expect(parts).toEqual([
      { debut: 0, longueur: 25 },
      { debut: 25, longueur: 25 },
      { debut: 50, longueur: 50 },
    ])
    expect(parts.reduce((s, p) => s + p.longueur, 0)).toBe(100)
  })

  it('sépare les parts par un écart, sauf s’il n’y en a qu’une', () => {
    expect(segmentsDonut([1, 1], 2)).toEqual([
      { debut: 1, longueur: 48 },
      { debut: 51, longueur: 48 },
    ])
    expect(segmentsDonut([0, 5, 0], 2)).toEqual([
      { debut: 0, longueur: 0 },
      { debut: 0, longueur: 100 },
      { debut: 100, longueur: 0 },
    ])
    expect(segmentsDonut([0, 0])).toEqual([
      { debut: 0, longueur: 0 },
      { debut: 0, longueur: 0 },
    ])
  })

  it('arrondit les pourcentages pour que leur somme fasse 100', () => {
    expect(pourcentages([1, 1, 1])).toEqual([34, 33, 33])
    expect(pourcentages([2, 1])).toEqual([67, 33])
    expect(pourcentages([7, 0, 3])).toEqual([70, 0, 30])
    expect(pourcentages([0, 0])).toEqual([0, 0])
    const liste = pourcentages([3, 5, 11, 2, 9, 1])
    expect(liste.reduce((a, b) => a + b, 0)).toBe(100)
  })

  it('place les sommets du radar sur leurs axes, à la bonne distance', () => {
    const points = pointsRadar([1, 0.5, 0, 1.5], 100, 100, 80)
    expect(points).toEqual([
      { x: 100, y: 20 },
      { x: 140, y: 100 },
      { x: 100, y: 100 },
      { x: 20, y: 100 },
    ])
    expect(polygone(points.slice(0, 2))).toBe('100,20 140,100')
  })

  it('donne aux pétales de la rosace une aire proportionnelle à la valeur', () => {
    const interieur = 20
    const exterieur = 100
    const aire = (r: number) => r ** 2 - interieur ** 2
    const plein = aire(rayonRosace(100, 100, interieur, exterieur))
    const quart = aire(rayonRosace(25, 100, interieur, exterieur))
    expect(rayonRosace(100, 100, interieur, exterieur)).toBe(exterieur)
    expect(rayonRosace(0, 100, interieur, exterieur)).toBe(interieur)
    expect(rayonRosace(3, 0, interieur, exterieur)).toBe(interieur)
    expect(quart / plein).toBeCloseTo(0.25, 2)
  })

  it('calcule le décalage du trait qui montre une part', () => {
    expect(decalage(0)).toBe(100)
    expect(decalage(0.25)).toBe(75)
    expect(decalage(2)).toBe(0)
  })
})
