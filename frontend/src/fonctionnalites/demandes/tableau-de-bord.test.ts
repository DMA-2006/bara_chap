import { describe, expect, it } from 'vitest'

import type { Demande, Statut } from '@/api/demandes'

import { actionsAFaire, compteurs, plusRecentes, prenomDe } from './tableau-de-bord'

const demande = (id: string, statut: Statut, cree_le = '2026-12-10T09:00:00Z') => ({ id, statut, cree_le }) as Demande

describe('tableau de bord du client', () => {
  it('liste ce qui attend le client, les travaux à valider d’abord', () => {
    const actions = actionsAFaire([
      demande('a', 'NOUVELLE'),
      demande('b', 'DEVIS_ENVOYE', '2026-12-09T09:00:00Z'),
      demande('c', 'FACTUREE'),
      demande('d', 'PREUVES_ENVOYEES'),
      demande('e', 'DEVIS_ENVOYE', '2026-12-11T09:00:00Z'),
    ])
    expect(actions.map(({ demande: d, action }) => `${d.id}:${action}`)).toEqual([
      'd:valider',
      'e:devis',
      'b:devis',
      'c:facture',
    ])
  })

  it('compte les demandes en cours et les devis à voir', () => {
    expect(
      compteurs([
        demande('a', 'NOUVELLE'),
        demande('b', 'DEVIS_ENVOYE'),
        demande('c', 'CLOTUREE'),
        demande('d', 'ANNULEE'),
      ]),
    ).toEqual({ enCours: 2, devisAVoir: 1, total: 4 })
  })

  it('garde les plus récentes', () => {
    const liste = plusRecentes(
      [demande('a', 'NOUVELLE', '2026-12-01T00:00:00Z'), demande('b', 'NOUVELLE', '2026-12-05T00:00:00Z')],
      1,
    )
    expect(liste.map((d) => d.id)).toEqual(['b'])
  })

  it('prend le prénom', () => {
    expect(prenomDe('  Awa Koné ')).toBe('Awa')
    expect(prenomDe('')).toBe('')
  })
})
