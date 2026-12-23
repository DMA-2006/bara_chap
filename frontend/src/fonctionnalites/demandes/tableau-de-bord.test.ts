import { describe, expect, it } from 'vitest'

import type { Demande, Statut } from '@/api/demandes'

import { actionsAFaire, compteurs, parService, plusRecentes, prenomDe } from './tableau-de-bord'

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

  it('compte les demandes en cours, les devis à voir et les travaux terminés', () => {
    expect(
      compteurs([
        demande('a', 'NOUVELLE'),
        demande('b', 'DEVIS_ENVOYE'),
        demande('c', 'CLOTUREE'),
        demande('d', 'ANNULEE'),
        demande('e', 'VALIDEE'),
      ]),
    ).toEqual({ enCours: 3, devisAVoir: 1, terminees: 2, total: 5 })
  })

  it('compte les demandes par service, la plus demandée d’abord', () => {
    expect(
      parService([
        { categorie: 'electricite' },
        { categorie: 'plomberie' },
        { categorie: 'plomberie' },
        { categorie: 'climatisation' },
      ]),
    ).toEqual([
      { metier: 'plomberie', nombre: 2 },
      { metier: 'climatisation', nombre: 1 },
      { metier: 'electricite', nombre: 1 },
    ])
    expect(parService([])).toEqual([])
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
