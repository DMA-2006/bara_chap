import { isRedirect } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'

import type { MonCompte } from '@/api/types'

import { espaceDuCompte, exigerCapacite, exigerPageCompte, redirectionCompte } from './roles'

function compte(role: MonCompte['utilisateur']['role'], est_client: boolean, est_prestataire: boolean): MonCompte {
  return {
    utilisateur: {
      id: 'u1',
      email: 'a@exemple.ci',
      telephone: '+2250700000000',
      nom: 'A',
      role,
      actif: true,
      cree_le: '2026-12-01T08:00:00Z',
    },
    est_client,
    est_prestataire,
    a_code_secret: false,
    a_photo: false,
  }
}

function redirection(appel: () => void): string | undefined {
  try {
    appel()
  } catch (erreur) {
    if (isRedirect(erreur)) return erreur.options.to as string
    throw erreur
  }
  return undefined
}

describe('gardes des espaces client et prestataire', () => {
  it('un compte « les deux » ouvre /client et /reparateur, quel que soit son rôle', () => {
    for (const role of ['client', 'reparateur'] as const) {
      const moi = compte(role, true, true)
      expect(redirection(() => exigerCapacite(moi, 'client'))).toBeUndefined()
      expect(redirection(() => exigerCapacite(moi, 'prestataire'))).toBeUndefined()
    }
  })

  it('renvoie un client seul de l’espace prestataire vers le sien', () => {
    expect(redirection(() => exigerCapacite(compte('client', true, false), 'prestataire'))).toBe('/client')
  })

  it('renvoie un prestataire seul de l’espace client vers le sien', () => {
    expect(redirection(() => exigerCapacite(compte('reparateur', false, true), 'client'))).toBe('/reparateur')
  })

  it('renvoie le personnel vers l’équipe', () => {
    expect(redirection(() => exigerCapacite(compte('admin', false, false), 'client'))).toBe('/equipe')
    expect(espaceDuCompte(compte('operateur', false, false))).toBe('/equipe')
  })

  it('un client devenu prestataire garde l’espace client comme accueil', () => {
    expect(espaceDuCompte(compte('client', true, true))).toBe('/client')
  })
})

describe('gardes des pages de « Mon compte »', () => {
  const avecLieu = (moi: MonCompte): MonCompte => ({
    ...moi,
    entreprise: { id: 'e1', nom: 'Awa', commune: 'cocody', adresse: 'Riviera 2' } as MonCompte['entreprise'],
  })

  it('le personnel n’a pas d’activité à ouvrir ni de position client', () => {
    for (const role of ['operateur', 'admin'] as const) {
      for (const page of ['devenir-client', 'devenir-prestataire', 'position'] as const) {
        expect(redirectionCompte(compte(role, false, false), page)).toBe('/equipe')
      }
    }
  })

  it('une activité déjà ouverte mène à son espace', () => {
    expect(redirectionCompte(compte('client', true, false), 'devenir-client')).toBe('/client')
    expect(redirectionCompte(compte('reparateur', false, true), 'devenir-prestataire')).toBe('/reparateur')
    expect(redirectionCompte(compte('client', true, true), 'devenir-prestataire')).toBe('/reparateur')
  })

  it('on peut ouvrir l’activité qui manque', () => {
    expect(redirectionCompte(compte('client', true, false), 'devenir-prestataire')).toBeNull()
    expect(redirectionCompte(compte('reparateur', false, true), 'devenir-client')).toBeNull()
  })

  it('la position client demande un lieu ; un prestataire seul règle la sienne dans son espace', () => {
    expect(redirectionCompte(avecLieu(compte('client', true, false)), 'position')).toBeNull()
    expect(redirectionCompte(avecLieu(compte('reparateur', true, true)), 'position')).toBeNull()
    expect(redirectionCompte(compte('reparateur', false, true), 'position')).toBe('/reparateur/position')
  })

  it('la garde renvoie là où la règle le dit', () => {
    expect(redirection(() => exigerPageCompte(compte('admin', false, false), 'position'))).toBe('/equipe')
    expect(redirection(() => exigerPageCompte(compte('reparateur', false, true), 'devenir-client'))).toBeUndefined()
  })
})
