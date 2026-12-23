import { describe, expect, it } from 'vitest'

import { operateurProbable } from './operateurs'
import { formaterNombre, grouperParMois, libelleMois } from './periodes'

const maintenant = new Date('2026-12-15T10:00:00Z')

describe('periodes', () => {
  it('nomme les mois par rapport à aujourd’hui', () => {
    expect(libelleMois('2026-12', maintenant)).toBe('Ce mois-ci')
    expect(libelleMois('2026-11', maintenant)).toBe('Le mois dernier')
    expect(libelleMois('2026-09', maintenant)).toBe('Septembre 2026')
    expect(libelleMois('2025-12', new Date('2026-01-03T10:00:00Z'))).toBe('Le mois dernier')
  })

  it('regroupe par mois, le plus récent d’abord, avec le total signé', () => {
    const lignes = [
      { date: '2026-11-02T10:00:00Z', montant: 5000 },
      { date: '2026-12-01T00:30:00Z', montant: 2000 },
      { date: '2026-12-10T10:00:00Z', montant: -500 },
    ]
    const groupes = grouperParMois(
      lignes,
      (l) => l.date,
      (l) => l.montant,
      maintenant,
    )
    expect(groupes.map((g) => [g.titre, g.total, g.elements.length])).toEqual([
      ['Ce mois-ci', 1500, 2],
      ['Le mois dernier', 5000, 1],
    ])
  })

  it('écrit les milliers avec une espace insécable lisible', () => {
    expect(formaterNombre(1250000)).toBe('1 250 000')
  })

  it('reconnaît l’opérateur au numéro ivoirien', () => {
    expect(operateurProbable('+2250700000021')).toBe('orange_money')
    expect(operateurProbable('05 75 93 73 97')).toBe('mtn_money')
    expect(operateurProbable('0102030405')).toBe('moov_money')
    expect(operateurProbable('2722000000')).toBeNull()
    expect(operateurProbable(null)).toBeNull()
  })
})
