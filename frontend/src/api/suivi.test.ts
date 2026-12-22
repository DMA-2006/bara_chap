import { describe, expect, it } from 'vitest'

import { enRoute, ilYA, initiales } from './suivi'

describe('suivi en route', () => {
  const maintenant = new Date('2026-12-22T10:00:00Z').getTime()

  it('dit depuis quand date la position', () => {
    expect(ilYA('2026-12-22T09:59:55Z', maintenant)).toBe('à l’instant')
    expect(ilYA('2026-12-22T09:59:20Z', maintenant)).toBe('il y a 40 s')
    expect(ilYA('2026-12-22T09:57:00Z', maintenant)).toBe('il y a 3 min')
    expect(ilYA('2026-12-22T08:00:00Z', maintenant)).toBe('il y a 2 h')
  })

  it('reconnaît un trajet en cours, même sans signal', () => {
    expect(enRoute({ etat: 'en_route' })).toBe(true)
    expect(enRoute({ etat: 'signal_perdu' })).toBe(true)
    expect(enRoute({ etat: 'arrive' })).toBe(false)
    expect(enRoute(undefined)).toBe(false)
  })

  it('tire les initiales du nom', () => {
    expect(initiales('Yao  Kouassi Plomberie')).toBe('YK')
    expect(initiales('awa')).toBe('A')
    expect(initiales(null)).toBe('?')
  })
})

describe('durée de trajet', () => {
  it('se lit en minutes puis en heures', async () => {
    const { formaterDuree } = await import('./itineraires')
    expect(formaterDuree(12)).toBe('12 min')
    expect(formaterDuree(65)).toBe('1 h 05')
  })
})
