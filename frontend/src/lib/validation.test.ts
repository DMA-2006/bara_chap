import { describe, expect, it } from 'vitest'

import { champCourriel, normaliserTelephone } from './validation'

describe('normaliserTelephone (même règle que le back)', () => {
  it.each([
    ['07 00 00 00 00', '+2250700000000'],
    ['01.02.03.04.05', '+2250102030405'],
    ['+225 05 11 22 33 44', '+2250511223344'],
    ['00225 0700000000', '+2250700000000'],
  ])('%s → %s', (saisie, attendu) => {
    expect(normaliserTelephone(saisie)).toBe(attendu)
  })

  it.each(['0200000000', '07000000', '+33612345678', 'abc'])('refuse %s', (saisie) => {
    expect(normaliserTelephone(saisie)).toBeNull()
  })
})

describe('champCourriel', () => {
  it('met en minuscules et retire les espaces, comme le back', () => {
    expect(champCourriel.parse('  Awa@Exemple.CI ')).toBe('awa@exemple.ci')
  })

  it('refuse une adresse invalide', () => {
    expect(champCourriel.safeParse('awa@').success).toBe(false)
  })
})
