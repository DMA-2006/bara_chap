import { describe, expect, it } from 'vitest'

import { aireLisse, cheminLisse, colonneSous, graduations, versY } from './echelles'

describe('graduations', () => {
  it('choisit des repères ronds', () => {
    expect(graduations(870_000)).toEqual({
      haut: 1_000_000,
      pas: 250_000,
      valeurs: [0, 250_000, 500_000, 750_000, 1_000_000],
    })
    expect(graduations(0).haut).toBe(1)
  })
})

describe('versY', () => {
  it('place 0 en bas et le maximum en haut', () => {
    expect(versY(0, 100, 10, 210)).toBe(210)
    expect(versY(100, 100, 10, 210)).toBe(10)
    expect(versY(50, 0, 10, 210)).toBe(210)
  })
})

describe('cheminLisse', () => {
  it('passe par chaque point, sans osciller sur un plateau', () => {
    const chemin = cheminLisse([
      { x: 0, y: 10 },
      { x: 10, y: 10 },
      { x: 20, y: 0 },
    ])
    expect(chemin.startsWith('M0,10')).toBe(true)
    expect(chemin).toContain(' 10,10')
    expect(chemin.endsWith(' 20,0')).toBe(true)
    // Plateau entre les deux premiers points : les poignées restent à y = 10.
    expect(chemin).toContain('C3.33,10 6.67,10 10,10')
  })

  it('ferme l’aire sur la ligne de base', () => {
    expect(
      aireLisse(
        [
          { x: 0, y: 5 },
          { x: 10, y: 0 },
        ],
        50,
      ),
    ).toMatch(/L10,50 L0,50 Z$/)
    expect(cheminLisse([])).toBe('')
  })
})

describe('colonneSous', () => {
  it('trouve la colonne touchée', () => {
    expect(colonneSous(5, 0, 100, 10)).toBe(0)
    expect(colonneSous(95, 0, 100, 10)).toBe(9)
    expect(colonneSous(500, 0, 100, 10)).toBe(9)
    expect(colonneSous(-5, 0, 100, 10)).toBe(0)
  })
})
