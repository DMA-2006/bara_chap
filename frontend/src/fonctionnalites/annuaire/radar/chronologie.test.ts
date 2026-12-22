import { describe, expect, it } from 'vitest'

import { allumesA, chronologie, DUREES_RADAR } from './chronologie'

const croissant = (valeurs: readonly number[]) => valeurs.every((v, i) => i === 0 || v >= valeurs[i - 1]!)

describe('chronologie du radar', () => {
  it('réponse rapide : le radar émet d’abord, puis les pros s’allument un par un, sans se presser', () => {
    const { revelations, fin } = chronologie(3, 300)
    expect(revelations).toHaveLength(3)
    expect(revelations[0]).toBe(DUREES_RADAR.premierEcho)
    expect(revelations.at(-1)).toBeLessThanOrEqual(DUREES_RADAR.finRevelations)
    expect(croissant(revelations)).toBe(true)
    // Chaque pro a le temps d'être vu.
    expect(revelations[1]! - revelations[0]!).toBe(DUREES_RADAR.ecartMax)
    expect(fin).toBe(revelations.at(-1)! + DUREES_RADAR.pause)
  })

  it('la recherche se dit finie entre 3 et ~5 s quand l’API répond vite, même avec beaucoup de pros', () => {
    for (const n of [0, 1, 2, 5, 12, 30, 50]) {
      for (const reponse of [0, 400, 1200]) {
        expect(chronologie(n, reponse).fin).toBeLessThanOrEqual(DUREES_RADAR.finRevelations + DUREES_RADAR.pause)
        expect(chronologie(n, reponse).fin).toBeGreaterThanOrEqual(DUREES_RADAR.spectacleMin)
      }
    }
  })

  it('aucun pro : on montre quand même le radar chercher', () => {
    expect(chronologie(0, 100)).toEqual({ revelations: [], fin: DUREES_RADAR.spectacleMin })
  })

  it('réponse lente : on émet jusqu’à la réponse, puis les pros s’allument plus vite', () => {
    const { revelations, fin } = chronologie(4, 3600)
    expect(revelations[0]).toBe(3600)
    expect(croissant(revelations)).toBe(true)
    expect(fin - 3600).toBeLessThanOrEqual(DUREES_RADAR.fenetreMin + DUREES_RADAR.pause)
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
