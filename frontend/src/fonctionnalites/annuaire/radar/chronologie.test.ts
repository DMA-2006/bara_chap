import { describe, expect, it } from 'vitest'

import { allumesA, chronologie, DUREES_RADAR } from './chronologie'

const croissant = (valeurs: readonly number[]) => valeurs.every((v, i) => i === 0 || v >= valeurs[i - 1]!)

describe('chronologie du radar', () => {
  it('réponse rapide : ~2 s de spectacle, les pros s’allument un par un', () => {
    const { revelations, fin } = chronologie(3, 300)
    expect(fin).toBe(DUREES_RADAR.spectacleMin)
    expect(revelations).toHaveLength(3)
    expect(revelations[0]).toBe(DUREES_RADAR.premierEcho)
    expect(revelations.at(-1)).toBeLessThanOrEqual(DUREES_RADAR.finRevelations)
    expect(croissant(revelations)).toBe(true)
    expect(new Set(revelations).size).toBe(3)
  })

  it('jamais plus de ~3 s quand l’API répond vite, même avec beaucoup de pros', () => {
    for (const n of [0, 1, 2, 5, 12, 30, 50]) {
      for (const reponse of [0, 400, 1200]) {
        expect(chronologie(n, reponse).fin).toBeLessThanOrEqual(3000)
        expect(chronologie(n, reponse).fin).toBeGreaterThanOrEqual(2000)
      }
    }
  })

  it('aucun pro : on montre quand même le radar 2 s', () => {
    expect(chronologie(0, 100)).toEqual({ revelations: [], fin: DUREES_RADAR.spectacleMin })
  })

  it('réponse lente : on émet jusqu’à la réponse, puis tout va vite', () => {
    const { revelations, fin } = chronologie(4, 2600)
    expect(revelations[0]).toBe(2600)
    expect(croissant(revelations)).toBe(true)
    expect(fin - 2600).toBeLessThanOrEqual(DUREES_RADAR.fenetreMin + DUREES_RADAR.pause)
  })

  it('mouvement réduit : tout est là dès la réponse, sans spectacle', () => {
    const { revelations, fin } = chronologie(3, 500, true)
    expect(revelations).toEqual([500, 500, 500])
    expect(fin).toBe(500 + DUREES_RADAR.sobre)
  })

  it('compte les pros allumés au fil du temps', () => {
    const chrono = chronologie(3, 0)
    expect(allumesA(chrono, 0)).toBe(0)
    expect(allumesA(chrono, chrono.revelations[0]!)).toBe(1)
    expect(allumesA(chrono, chrono.fin)).toBe(3)
  })
})
