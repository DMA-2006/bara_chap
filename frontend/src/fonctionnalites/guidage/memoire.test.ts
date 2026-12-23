import { afterEach, describe, expect, it } from 'vitest'

import { CLE_GUIDAGE_DESACTIVE, dejaVu, marquerVu, oublierVu, sujetBienvenue } from './memoire'

afterEach(() => window.localStorage.clear())

describe('mémoire du guidage', () => {
  it('retient ce qui a été vu, par compte et par mode', () => {
    const client = sujetBienvenue('u1', 'client')
    expect(dejaVu(client)).toBe(false)
    marquerVu(client)
    expect(dejaVu(client)).toBe(true)
    expect(dejaVu(sujetBienvenue('u1', 'prestataire'))).toBe(false)
    expect(dejaVu(sujetBienvenue('u2', 'client'))).toBe(false)
    oublierVu(client)
    expect(dejaVu(client)).toBe(false)
  })

  it('le drapeau des tests coupe tout le guidage', () => {
    window.localStorage.setItem(CLE_GUIDAGE_DESACTIVE, '1')
    expect(dejaVu('astuce:exposer')).toBe(true)
  })
})
