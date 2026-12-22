import { beforeEach, describe, expect, it } from 'vitest'

import type { MonCompte } from '@/api/types'
import { CLE_APRES_CONNEXION } from '@/fonctionnalites/accueil/cibles'

import { adresseClientSure, prendreAdresseApresConnexion } from './acces'

function compte(role: string, est_client: boolean, est_prestataire = false): MonCompte {
  return { utilisateur: { role }, est_client, est_prestataire } as unknown as MonCompte
}

const CLIENT = compte('client', true)

beforeEach(() => sessionStorage.clear())

describe('retour après connexion', () => {
  it('lit puis efface l’adresse notée par l’accueil', () => {
    sessionStorage.setItem(CLE_APRES_CONNEXION, '/client/annuaire?metier=plomberie')
    expect(prendreAdresseApresConnexion()).toBe('/client/annuaire?metier=plomberie')
    expect(sessionStorage.getItem(CLE_APRES_CONNEXION)).toBeNull()
    expect(prendreAdresseApresConnexion()).toBeNull()
  })

  it('accepte une page de l’espace client pour un compte client', () => {
    expect(adresseClientSure('/client/annuaire?commune=cocody', CLIENT)).toBe('/client/annuaire?commune=cocody')
    expect(adresseClientSure('/client/nouvelle', compte('reparateur', true, true))).toBe('/client/nouvelle')
  })

  it.each([
    'https://pirate.exemple/client/x',
    '//pirate.exemple/client/',
    '/client',
    '/reparateur/missions',
    '/client/../equipe',
    '/client/\\\\pirate.exemple',
    'javascript:alert(1)',
    '',
  ])('refuse %s', (adresse) => {
    expect(adresseClientSure(adresse, CLIENT)).toBeNull()
  })

  it('ignore l’adresse pour un compte qui n’est pas client', () => {
    expect(adresseClientSure('/client/annuaire', compte('reparateur', false, true))).toBeNull()
    expect(adresseClientSure('/client/annuaire', compte('admin', false))).toBeNull()
  })
})
