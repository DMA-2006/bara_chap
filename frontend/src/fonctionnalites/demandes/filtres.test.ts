import { describe, expect, it } from 'vitest'

import type { Demande } from '@/api/demandes'

import { filtrerDemandes, filtresActifs, lireFiltres } from './filtres'

const base: Demande = {
  id: 'd1',
  reference: 'D-2026-000001',
  categorie: 'plomberie',
  urgence: 'normale',
  description: 'Fuite sous l’évier de la cuisine',
  statut: 'NOUVELLE',
  commune: 'cocody',
  cree_le: '2026-12-01T09:00:00Z',
} as Demande

const DEMANDES: Demande[] = [
  base,
  {
    ...base,
    id: 'd2',
    reference: 'D-2026-000002',
    categorie: 'electricite',
    description: 'Prises qui chauffent',
    commune: 'yopougon',
    cree_le: '2026-12-05T09:00:00Z',
  },
  { ...base, id: 'd3', reference: 'D-2026-000003', statut: 'CLOTUREE', cree_le: '2026-11-01T09:00:00Z' },
]

const ids = (liste: Demande[]) => liste.map((d) => d.id)

describe('filtres des demandes', () => {
  it('montre les demandes en cours par défaut, les plus récentes d’abord', () => {
    expect(ids(filtrerDemandes(DEMANDES, {}))).toEqual(['d2', 'd1'])
    expect(ids(filtrerDemandes(DEMANDES, { etat: 'terminees' }))).toEqual(['d3'])
    expect(ids(filtrerDemandes(DEMANDES, { etat: 'toutes' }))).toEqual(['d2', 'd1', 'd3'])
  })

  it('cherche dans la description, le service, la ville et le numéro, sans accents', () => {
    expect(ids(filtrerDemandes(DEMANDES, { q: 'EVIER' }))).toEqual(['d1'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'electricite' }))).toEqual(['d2'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'yopougon prises' }))).toEqual(['d2'])
    expect(ids(filtrerDemandes(DEMANDES, { q: '000003', etat: 'toutes' }))).toEqual(['d3'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'fuite yopougon' }))).toEqual([])
  })

  it('filtre par service', () => {
    expect(ids(filtrerDemandes(DEMANDES, { service: 'plomberie', etat: 'toutes' }))).toEqual(['d1', 'd3'])
  })

  it('lit les paramètres de l’adresse en ignorant l’inconnu', () => {
    expect(lireFiltres({ q: 'fuite', etat: 'toutes', service: 'plomberie' })).toEqual({
      q: 'fuite',
      etat: 'toutes',
      service: 'plomberie',
    })
    expect(lireFiltres({ q: '  ', etat: 'nimporte', service: 'astronaute' })).toEqual({})
    expect(lireFiltres({ etat: 'en_cours' })).toEqual({})
    expect(filtresActifs({})).toBe(false)
    expect(filtresActifs({ service: 'plomberie' })).toBe(true)
  })
})
