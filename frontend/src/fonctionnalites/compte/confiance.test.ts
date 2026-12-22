import { describe, expect, it } from 'vitest'

import type { MonCompte } from '@/api/types'

import { etatsConfiance, niveauConfiance } from './confiance'

const UTILISATEUR: MonCompte['utilisateur'] = {
  id: 'u1',
  email: 'a@exemple.ci',
  telephone: '+2250700000000',
  nom: 'A',
  role: 'client',
  actif: true,
  cree_le: '2026-12-01T08:00:00Z',
}

describe('badges de confiance', () => {
  it('un client seul : e-mail, photo, téléphone, avec ce qui manque', () => {
    const etats = etatsConfiance({ utilisateur: UTILISATEUR, a_photo: false, est_prestataire: false })
    expect(etats.map((e) => e.badge)).toEqual(['email_confirme', 'photo', 'telephone'])
    const photo = etats.find((e) => e.badge === 'photo')
    expect(photo?.obtenu).toBe(false)
    expect(photo?.action?.vers).toBe('photo')
    expect(etats.find((e) => e.badge === 'telephone')?.obtenu).toBe(true)
  })

  it('un prestataire : se fie aux badges du back et ajoute référence et validation', () => {
    const etats = etatsConfiance(
      {
        utilisateur: UTILISATEUR,
        a_photo: false,
        est_prestataire: true,
        reparateur: {
          metiers: [],
          communes: [],
          numero_paiement: '',
          moyen_paiement: null,
          statut: 'a_examiner',
          contrat_signe_le: null,
        },
      },
      ['email_confirme', 'photo', 'telephone'],
    )
    expect(etats.map((e) => [e.badge, e.obtenu])).toEqual([
      ['email_confirme', true],
      ['photo', true],
      ['telephone', true],
      ['reference', false],
      ['valide', false],
    ])
    const valide = etats.find((e) => e.badge === 'valide')
    expect(valide?.detail).toMatch(/examen/)
    expect(valide?.action).toBeUndefined()
    expect(etats.find((e) => e.badge === 'reference')?.action?.vers).toBe('/reparateur/inscription')
  })
})

describe('niveauConfiance', () => {
  it('dit où en est la jauge', () => {
    expect(niveauConfiance(0, 3)).toBe('à construire')
    expect(niveauConfiance(1, 5)).toBe('en route')
    expect(niveauConfiance(3, 5)).toBe('bonne')
    expect(niveauConfiance(3, 3)).toBe('excellente')
    expect(niveauConfiance(0, 0)).toBe('à construire')
  })
})
