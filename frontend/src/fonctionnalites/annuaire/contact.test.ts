import { describe, expect, it } from 'vitest'

import { lienAppel, lienWhatsApp, numeroInternational } from './contact'

describe('contact', () => {
  it('normalise les numéros ivoiriens', () => {
    expect(numeroInternational('+2250700000021')).toBe('2250700000021')
    expect(numeroInternational('+225 07 00 00 00 21')).toBe('2250700000021')
    expect(numeroInternational('002250700000021')).toBe('2250700000021')
    expect(numeroInternational('07 00 00 00 21')).toBe('2250700000021')
    expect(numeroInternational('07-00.00 00 21')).toBe('2250700000021')
  })

  it('refuse ce qui n’est pas un numéro reconnu', () => {
    expect(numeroInternational('12345')).toBeNull()
    expect(numeroInternational('+33612345678')).toBeNull()
    expect(numeroInternational('appelez-moi')).toBeNull()
  })

  it('construit les liens Appeler et WhatsApp', () => {
    expect(lienAppel('+2250700000021')).toBe('tel:+2250700000021')
    expect(lienWhatsApp('07 00 00 00 21')).toBe('https://wa.me/2250700000021')
    expect(lienWhatsApp('+2250700000021', 'Bonjour, besoin d’un plombier')).toBe(
      'https://wa.me/2250700000021?text=Bonjour%2C%20besoin%20d%E2%80%99un%20plombier',
    )
    expect(lienWhatsApp('n/a')).toBeNull()
  })
})
