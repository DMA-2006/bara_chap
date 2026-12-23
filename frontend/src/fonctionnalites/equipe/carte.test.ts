import { describe, expect, it } from 'vitest'

import type { DemandeInterne } from '@/api/equipe'
import { styleMetier } from '@/composants/icones-metiers'
import { distanceKm } from '@/lib/geo/distance'

import {
  ecarterSuperposees,
  epinglesDemandes,
  indexDistances,
  legendeServices,
  libelleDistance,
  sansPosition,
} from './carte'
import { DEMANDE } from './donnees-test'

const demande = (suite: Partial<DemandeInterne>): DemandeInterne => ({ ...DEMANDE, ...suite })

describe('epinglesDemandes', () => {
  it('épingle les demandes en cours qui ont un point GPS, à la couleur de leur service', () => {
    const epingles = epinglesDemandes([
      demande({ id: 'a', statut: 'NOUVELLE', latitude: 5.35, longitude: -4.0, categorie: 'electricite' }),
      demande({ id: 'b', statut: 'EN_COURS', latitude: null, longitude: null }),
      demande({ id: 'c', statut: 'CLOTUREE', latitude: 5.3, longitude: -4.1 }),
      demande({ id: 'd', statut: 'ANNULEE', latitude: 5.3, longitude: -4.1 }),
    ])
    expect(epingles).toEqual([
      {
        id: 'a',
        latitude: 5.35,
        longitude: -4.0,
        metier: 'electricite',
        couleur: styleMetier('electricite').teinte,
        titre: 'Boutique Awa · BC-3',
      },
    ])
  })

  it('compte les demandes en cours sans position', () => {
    expect(
      sansPosition([
        demande({ statut: 'AFFECTEE', latitude: null }),
        demande({ statut: 'ANNULEE', latitude: null }),
        demande({ statut: 'NOUVELLE', latitude: 5, longitude: -4 }),
      ]),
    ).toBe(1)
  })
})

describe('ecarterSuperposees', () => {
  it('sépare les épingles du même lieu sans toucher aux autres', () => {
    const lieu = { statut: 'NOUVELLE', latitude: 5.36, longitude: -3.98 } as const
    const epingles = epinglesDemandes([
      demande({ ...lieu, id: '1' }),
      demande({ ...lieu, id: '2' }),
      demande({ ...lieu, id: '3', latitude: 5.4 }),
    ])
    const [a, b, seule] = ecarterSuperposees(epingles)
    expect(distanceKm(a!, b!)).toBeCloseTo(0.06, 2)
    expect(distanceKm(a!, lieu)).toBeCloseTo(0.03, 2)
    expect(seule).toEqual(epingles[2])
  })
})

describe('legendeServices', () => {
  it('range les services du plus fréquent au moins fréquent', () => {
    const epingles = epinglesDemandes([
      demande({ id: '1', statut: 'NOUVELLE', latitude: 5, longitude: -4, categorie: 'peinture' }),
      demande({ id: '2', statut: 'NOUVELLE', latitude: 5, longitude: -4, categorie: 'plomberie' }),
      demande({ id: '3', statut: 'NOUVELLE', latitude: 5, longitude: -4, categorie: 'plomberie' }),
    ])
    expect(legendeServices(epingles)).toEqual([
      { metier: 'plomberie', nombre: 2 },
      { metier: 'peinture', nombre: 1 },
    ])
  })
})

describe('distances', () => {
  it('indexe les distances connues par prestataire', () => {
    const index = indexDistances([
      { id: 'p1', distance_km: 2.4, distance_approx: false },
      { id: 'p2', distance_km: null, distance_approx: false },
      { id: 'p3', distance_km: 12, distance_approx: true },
    ])
    expect([...index.keys()]).toEqual(['p1', 'p3'])
    expect(index.get('p3')).toEqual({ km: 12, approx: true })
  })

  it('marque toutes les distances approximatives quand la demande n’a pas de point GPS', () => {
    const index = indexDistances([{ id: 'p1', distance_km: 2.4, distance_approx: false }], true)
    expect(index.get('p1')).toEqual({ km: 2.4, approx: true })
  })

  it('écrit la distance en mètres sous 1 km, en km au-delà, avec ≈ si elle part du centre de la commune', () => {
    expect(libelleDistance({ km: 0.43, approx: false })).toBe('430 m')
    expect(libelleDistance({ km: 0.01, approx: false })).toBe('50 m')
    expect(libelleDistance({ km: 3.2, approx: false })).toBe('3,2 km')
    expect(libelleDistance({ km: 12, approx: true })).toBe('≈ 12 km')
  })
})
