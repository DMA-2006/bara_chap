import { describe, expect, it } from 'vitest'

import { libellePlage, lirePage, numerosVisibles, pageAdresse, trancher } from './paginer'

const liste = Array.from({ length: 87 }, (_, i) => i + 1)

describe('trancher', () => {
  it('donne une page seule en mode numéroté', () => {
    const t = trancher(liste, 2, 20, 'numeros')
    expect(t.elements[0]).toBe(21)
    expect(t.elements).toHaveLength(20)
    expect([t.debut, t.fin, t.total, t.pages, t.suite]).toEqual([21, 40, 87, 5, true])
  })

  it('cumule les pages en mode progressif', () => {
    const t = trancher(liste, 3, 20, 'progressif')
    expect(t.elements).toHaveLength(60)
    expect([t.debut, t.fin]).toEqual([1, 60])
  })

  it('ramène une page hors limites dans la liste', () => {
    expect(trancher(liste, 99, 20).page).toBe(5)
    expect(trancher(liste, 99, 20).elements).toHaveLength(7)
    expect(trancher(liste, 0, 20).page).toBe(1)
    expect(trancher(liste, 5, 20).suite).toBe(false)
  })

  it('accepte une liste vide', () => {
    const t = trancher([], 3)
    expect([t.page, t.pages, t.debut, t.fin, t.total, t.suite]).toEqual([1, 1, 0, 0, 0, false])
  })
})

describe('numerosVisibles', () => {
  it('garde les bouts, la page et ses voisines', () => {
    expect(numerosVisibles(6, 12)).toEqual([1, 'ellipse', 5, 6, 7, 'ellipse', 12])
  })

  it('ne cache jamais un seul numéro derrière « … »', () => {
    expect(numerosVisibles(3, 12)).toEqual([1, 2, 3, 4, 'ellipse', 12])
    expect(numerosVisibles(4, 12)).toEqual([1, 2, 3, 4, 5, 'ellipse', 12])
  })

  it('montre tout quand il y a peu de pages', () => {
    expect(numerosVisibles(1, 3)).toEqual([1, 2, 3])
    expect(numerosVisibles(1, 1)).toEqual([1])
  })
})

describe('adresse et libellés', () => {
  it('lit ?page= avec prudence', () => {
    expect(lirePage('3')).toBe(3)
    expect(lirePage(4)).toBe(4)
    expect(lirePage('1')).toBeUndefined()
    expect(lirePage('-2')).toBeUndefined()
    expect(lirePage('2.5')).toBeUndefined()
    expect(lirePage('abc')).toBeUndefined()
    expect(pageAdresse(1)).toBeUndefined()
    expect(pageAdresse(2)).toBe(2)
  })

  it('écrit « 21–40 sur 87 »', () => {
    expect(libellePlage({ debut: 21, fin: 40, total: 87 })).toBe('21–40 sur 87')
    expect(libellePlage({ debut: 1, fin: 12, total: 12 })).toBe('12')
    expect(libellePlage({ debut: 0, fin: 0, total: 0 })).toBe('0')
  })
})
