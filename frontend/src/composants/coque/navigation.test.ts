import { describe, expect, it } from 'vitest'

import type { MonCompte } from '@/api/types'

import { capacitesDuCompte, libelleDuCompte, modeDuChemin, modesDuCompte, ongletsDuRole } from './navigation'

function compte(changements: Partial<MonCompte> & { role?: MonCompte['utilisateur']['role'] } = {}): MonCompte {
  const { role = 'client', ...reste } = changements
  return {
    utilisateur: {
      id: 'u1',
      email: 'awa@exemple.ci',
      telephone: '+2250700000000',
      nom: 'Awa Koné',
      role,
      actif: true,
      cree_le: '2026-12-01T08:00:00Z',
    },
    est_client: false,
    est_prestataire: false,
    a_code_secret: false,
    a_photo: false,
    ...reste,
  }
}

describe('modes du compte', () => {
  it('un compte qui a les deux capacités ouvre les deux modes, client d’abord', () => {
    const moi = compte({ est_client: true, est_prestataire: true })
    expect(modesDuCompte(moi.utilisateur.role, capacitesDuCompte(moi))).toEqual(['client', 'prestataire'])
  })

  it('se fie aux capacités plutôt qu’au rôle', () => {
    const moi = compte({ role: 'client', est_prestataire: true })
    expect(modesDuCompte('client', capacitesDuCompte(moi))).toEqual(['prestataire'])
  })

  it('se replie sur le rôle quand l’API ne renvoie aucune capacité', () => {
    expect(capacitesDuCompte(compte({ role: 'reparateur' }))).toEqual({ client: false, prestataire: true })
    expect(modesDuCompte('client', capacitesDuCompte(compte()))).toEqual(['client'])
  })

  it('le personnel n’a que le mode équipe', () => {
    const moi = compte({ role: 'admin', est_client: true })
    expect(capacitesDuCompte(moi)).toEqual({ client: false, prestataire: false })
    expect(modesDuCompte('admin', capacitesDuCompte(moi))).toEqual(['equipe'])
  })

  it('le mode affiché suit l’adresse, sinon le premier mode', () => {
    const deux = ['client', 'prestataire'] as const
    expect(modeDuChemin('/reparateur/missions/1', deux)).toBe('prestataire')
    expect(modeDuChemin('/client/demandes', deux)).toBe('client')
    expect(modeDuChemin('/compte', deux)).toBe('client')
    expect(modeDuChemin('/reparateur', ['client'])).toBe('client')
  })

  it('onglets du mode client : Exposer en action principale', () => {
    const principal = ongletsDuRole('client', 'client').find((o) => o.principal)
    expect(principal?.libelle).toBe('Exposer')
    expect(ongletsDuRole('client', 'prestataire').some((o) => o.to.startsWith('/reparateur'))).toBe(true)
  })

  it('le client a un onglet « Pros » vers l’annuaire', () => {
    const pros = ongletsDuRole('client', 'client').find((o) => o.libelle === 'Pros')
    expect(pros?.to).toBe('/client/prestataires')
  })

  it('le prestataire a les opportunités en action principale, la barre du bas garde 5 places', () => {
    const onglets = ongletsDuRole('reparateur', 'prestataire')
    expect(onglets.find((o) => o.principal)?.to).toBe('/reparateur/opportunites')
    expect(onglets.filter((o) => !o.lateral)).toHaveLength(5)
  })
})

describe('libellé du compte', () => {
  it('dit le type et les capacités', () => {
    expect(libelleDuCompte(compte({ est_client: true, type_compte: 'particulier' }))).toBe('Particulier')
    expect(libelleDuCompte(compte({ est_client: true, type_compte: 'entreprise' }))).toBe('Entreprise')
    expect(libelleDuCompte(compte({ role: 'reparateur', est_prestataire: true }))).toBe('Prestataire')
    expect(libelleDuCompte(compte({ est_client: true, est_prestataire: true, type_compte: 'particulier' }))).toBe(
      'Particulier · client et prestataire',
    )
    expect(libelleDuCompte(compte({ role: 'operateur' }))).toBe('Opérations')
  })
})
