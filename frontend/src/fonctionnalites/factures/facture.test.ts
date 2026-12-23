import { describe, expect, it } from 'vitest'

import { type Facture, lienWhatsApp, messageFacture } from '@/api/factures'

import { filtrerFactures, lireRechercheFactures, nomFichier, resteTotal } from './facture'

const base: Facture = {
  id: 'f1',
  numero: 'F-2026-000001',
  demande_id: 'd1',
  reference: 'BC-2026-000006',
  client_nom: 'Maquis Chez Awa',
  client_adresse: 'Cocody',
  client_contact: 'Awa',
  lignes: [{ libelle: 'Intervention plomberie', montant: 10_000 }],
  montant: 10_000,
  deja_paye: 4_000,
  reste_a_payer: 6_000,
  statut: 'emise',
  emise_le: '2026-12-10T10:00:00Z',
  echeance_le: '2026-12-25T10:00:00Z',
  payee_le: null,
}
const factures: Facture[] = [
  base,
  { ...base, id: 'f2', numero: 'F-2026-000002', statut: 'en_retard', client_nom: 'Boulangerie du Plateau' },
  { ...base, id: 'f3', numero: 'F-2026-000003', statut: 'payee', reste_a_payer: 0 },
]

describe('factures', () => {
  it('« À payer » compte aussi les factures en retard', () => {
    expect(filtrerFactures(factures, 'a_payer', '').map((f) => f.id)).toEqual(['f1', 'f2'])
    expect(filtrerFactures(factures, 'en_retard', '').map((f) => f.id)).toEqual(['f2'])
    expect(filtrerFactures(factures, 'payees', '').map((f) => f.id)).toEqual(['f3'])
  })

  it('cherche dans le numéro, la demande et le client, sans accents', () => {
    expect(filtrerFactures(factures, 'toutes', 'boulangerie').map((f) => f.id)).toEqual(['f2'])
    expect(filtrerFactures(factures, 'toutes', '000003').map((f) => f.id)).toEqual(['f3'])
  })

  it('additionne ce qui reste à encaisser', () => {
    expect(resteTotal(factures)).toBe(12_000)
  })

  it('lit l’adresse avec prudence', () => {
    expect(lireRechercheFactures({ filtre: 'payees', page: '2', q: 'F-2026' })).toEqual({
      filtre: 'payees',
      page: 2,
      q: 'F-2026',
    })
    expect(lireRechercheFactures({ filtre: 'toutes', page: '0', q: ' ' })).toEqual({})
    expect(lireRechercheFactures({ filtre: 'pirate' })).toEqual({})
  })

  it('prépare le partage et le nom du fichier', () => {
    expect(messageFacture(base)).toMatch(/F-2026-000001.*Reste à payer : 6\s000\sF\sCFA/)
    expect(lienWhatsApp(base, 'https://app/client/factures/d1')).toMatch(/^https:\/\/wa\.me\/\?text=/)
    expect(nomFichier({ numero: 'F-1', client_nom: 'A/B' })).toBe('Facture F-1 - A B')
  })
})
