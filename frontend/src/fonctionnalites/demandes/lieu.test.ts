import { describe, expect, it } from 'vitest'

import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'

import { composerAdresse, decouperAdresse, estCentreDeCommune, lieuVide, schemaLieu, versLieu } from './lieu'

const contact = { nom: 'Awa Koné', telephone: '+2250700000000' }

describe('lieu d’intervention', () => {
  it('range le quartier et le repère dans l’adresse, et les retrouve', () => {
    const adresse = composerAdresse(' Riviera 3 ', 'derrière la pharmacie · portail bleu')
    expect(adresse).toBe('Riviera 3 · derrière la pharmacie · portail bleu')
    expect(decouperAdresse(adresse)).toEqual({ quartier: 'Riviera 3', repere: 'derrière la pharmacie · portail bleu' })
    expect(composerAdresse('', '  ')).toBeNull()
    expect(decouperAdresse('Angré 8e tranche')).toEqual({ quartier: 'Angré 8e tranche', repere: '' })
    expect(decouperAdresse(null)).toEqual({ quartier: '', repere: '' })
  })

  it('exige une épingle ou un quartier', () => {
    const vide = schemaLieu.safeParse(lieuVide(contact))
    expect(vide.success).toBe(false)
    expect(vide.error?.issues[0]?.message).toBe('Placez l’épingle ou donnez votre quartier')
    expect(schemaLieu.safeParse({ ...lieuVide(contact), repere: 'Face au maquis' }).success).toBe(true)
    expect(schemaLieu.safeParse({ ...lieuVide(contact), latitude: 5.36, longitude: -3.99 }).success).toBe(true)
  })

  it('ne prend pas le centre d’une commune pour le lieu exact', () => {
    const { latitude, longitude } = CENTRES_COMMUNES.cocody
    expect(estCentreDeCommune({ latitude, longitude })).toBe(true)
    expect(estCentreDeCommune({ latitude: latitude + 0.0005, longitude })).toBe(false)
  })

  it('donne au back la position, l’adresse et le contact', () => {
    const saisie = schemaLieu.parse({ ...lieuVide(contact), latitude: 5.36, longitude: -3.99, quartier: 'Riviera 3' })
    expect(versLieu(saisie)).toEqual({
      latitude: 5.36,
      longitude: -3.99,
      adresse: 'Riviera 3',
      contact_nom: 'Awa Koné',
      contact_telephone: '+2250700000000',
    })
  })
})
