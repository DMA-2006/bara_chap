import { describe, expect, it } from 'vitest'

import type { DemandeInterne } from '@/api/equipe'
import type { ReparateurInterne } from '@/api/reseau-reparateurs'

import {
  correspond,
  ecrireListe,
  filtrerDemandes,
  filtrerReparateurs,
  lireListe,
  lireTexte,
  nombreFiltres,
  normaliser,
  optionsPresentes,
} from './filtres'

const demande = (surcharge: Partial<DemandeInterne>): DemandeInterne => ({
  id: 'd1',
  reference: 'BC-2026-000001',
  categorie: 'plomberie',
  urgence: 'normale',
  description: 'Fuite sous l’évier de la cuisine',
  statut: 'NOUVELLE',
  commune: 'cocody',
  cree_le: '2026-12-10T10:00:00Z',
  entreprise_id: 'e1',
  entreprise_nom: 'Maquis Chez Awa',
  cree_par: 'u1',
  operateur_id: null,
  latitude: null,
  longitude: null,
  adresse: 'Riviera 2, près de la pharmacie',
  contact_nom: 'Awa Koné',
  contact_telephone: '+2250700000002',
  accord_client_le: null,
  ...surcharge,
})

const DEMANDES = [
  demande({}),
  demande({
    id: 'd2',
    reference: 'BC-2026-000002',
    categorie: 'electricite',
    urgence: 'critique',
    statut: 'EN_COURS',
    commune: 'yopougon',
    description: 'Disjoncteur qui saute',
    entreprise_nom: 'Boutique Traoré',
    adresse: null,
    contact_nom: null,
    contact_telephone: null,
  }),
  demande({ id: 'd3', reference: 'BC-2026-000003', statut: 'AFFECTEE', urgence: 'urgente' }),
]

const reparateur = (surcharge: Partial<ReparateurInterne>): ReparateurInterne => ({
  id: 'r1',
  nom: 'Koné Services',
  telephone: '+2250700000012',
  metiers: ['plomberie'],
  communes: ['yopougon'],
  numero_paiement: '+2250700000012',
  moyen_paiement: null,
  statut: 'valide',
  contrat_signe_le: null,
  actif: true,
  score_interne: null,
  identite_verifiee_le: null,
  a_une_photo: false,
  a_une_piece_identite: false,
  inscrit_le: null,
  envoye_le: null,
  ...surcharge,
})

const RESEAU = [
  reparateur({}),
  reparateur({
    id: 'r2',
    nom: 'Traoré Électricité',
    telephone: '+2250700000013',
    metiers: ['electricite'],
    communes: ['cocody'],
  }),
  reparateur({ id: 'r3', nom: 'Yao Plomberie', communes: ['cocody', 'bingerville'] }),
]

const ids = (liste: readonly { id: string }[]) => liste.map((e) => e.id)

describe('recherche texte', () => {
  it('ignore casse et accents', () => {
    expect(normaliser('Électricité À Cocody')).toBe('electricite a cocody')
    expect(correspond('electricite', ['Électricité'])).toBe(true)
    expect(correspond('ÉVIER', ['Fuite sous l’évier'])).toBe(true)
  })

  it('exige chaque mot, dans n’importe quel ordre', () => {
    expect(correspond('cocody fuite', ['Fuite', 'Abidjan · Cocody'])).toBe(true)
    expect(correspond('cocody panne', ['Fuite', 'Abidjan · Cocody'])).toBe(false)
  })

  it('retrouve un numéro saisi avec ou sans espaces', () => {
    expect(correspond('07 00 00 00 02', ['+2250700000002'])).toBe(true)
    expect(correspond('0700000002', ['+2250700000002'])).toBe(true)
    expect(correspond('07 99', ['+2250700000002'])).toBe(false)
  })

  it('une recherche vide garde tout', () => {
    expect(correspond('   ', ['rien'])).toBe(true)
  })
})

describe('filtrerDemandes', () => {
  it('cherche dans le numéro, le client, la description, la commune, le contact', () => {
    expect(ids(filtrerDemandes(DEMANDES, { q: 'BC-2026-000002' }))).toEqual(['d2'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'traore' }))).toEqual(['d2'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'disjoncteur' }))).toEqual(['d2'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'yopougon' }))).toEqual(['d2'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'riviera pharmacie' }))).toEqual(['d1', 'd3'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'awa kone' }))).toEqual(['d1', 'd3'])
    expect(ids(filtrerDemandes(DEMANDES, { q: 'électricité' }))).toEqual(['d2'])
  })

  it('combine les puces : OU dans un même filtre, ET entre filtres', () => {
    expect(ids(filtrerDemandes(DEMANDES, { urgences: ['critique', 'urgente'] }))).toEqual(['d2', 'd3'])
    expect(ids(filtrerDemandes(DEMANDES, { urgences: ['critique', 'urgente'], metiers: ['plomberie'] }))).toEqual([
      'd3',
    ])
    expect(ids(filtrerDemandes(DEMANDES, { statuts: ['AFFECTEE', 'EN_COURS'], communes: ['cocody'] }))).toEqual(['d3'])
    expect(ids(filtrerDemandes(DEMANDES, { metiers: [], communes: [] }))).toEqual(['d1', 'd2', 'd3'])
  })

  it('rien ne correspond : liste vide', () => {
    expect(filtrerDemandes(DEMANDES, { q: 'climatiseur' })).toEqual([])
  })
})

describe('filtrerReparateurs', () => {
  it('cherche dans le nom, le téléphone, les services et les communes', () => {
    expect(ids(filtrerReparateurs(RESEAU, { q: 'traore' }))).toEqual(['r2'])
    expect(ids(filtrerReparateurs(RESEAU, { q: '07 00 00 00 13' }))).toEqual(['r2'])
    expect(ids(filtrerReparateurs(RESEAU, { q: 'plomberie bingerville' }))).toEqual(['r3'])
  })

  it('garde un réparateur qui couvre une des communes choisies', () => {
    expect(ids(filtrerReparateurs(RESEAU, { communes: ['bingerville', 'yopougon'] }))).toEqual(['r1', 'r3'])
    expect(ids(filtrerReparateurs(RESEAU, { communes: ['cocody'], metiers: ['plomberie'] }))).toEqual(['r3'])
  })
})

describe('filtres dans l’adresse', () => {
  it('lit une liste séparée par des virgules, sans valeur inconnue ni doublon', () => {
    const connues = { plomberie: 'Plomberie', electricite: 'Électricité' }
    expect(lireListe('plomberie,inconnu,plomberie,electricite', connues)).toEqual(['plomberie', 'electricite'])
    expect(lireListe(['electricite'], connues)).toEqual(['electricite'])
    expect(lireListe(undefined, connues)).toEqual([])
    expect(lireListe('toString,__proto__', connues)).toEqual([])
  })

  it('écrit une liste vide comme une absence', () => {
    expect(ecrireListe([])).toBeUndefined()
    expect(ecrireListe(['a', 'b'])).toBe('a,b')
  })

  it('lit la recherche texte (100 caractères au plus, vide = absente)', () => {
    expect(lireTexte('  ')).toBeUndefined()
    expect(lireTexte(1234)).toBe('1234')
    expect(lireTexte('x'.repeat(150))).toHaveLength(100)
    expect(lireTexte({})).toBeUndefined()
  })

  it('compte les filtres actifs', () => {
    expect(nombreFiltres({ q: ' ', metiers: [], communes: [] })).toBe(0)
    expect(nombreFiltres({ q: 'fuite', metiers: ['plomberie'], communes: [] })).toBe(2)
  })
})

describe('optionsPresentes', () => {
  it('ne propose que les valeurs présentes et celles déjà choisies, dans l’ordre du référentiel', () => {
    const libelles = { a: 'A', b: 'B', c: 'C', d: 'D' }
    expect(optionsPresentes(libelles, ['c', 'a', 'c'], ['d'])).toEqual({ a: 'A', c: 'C', d: 'D' })
  })
})
