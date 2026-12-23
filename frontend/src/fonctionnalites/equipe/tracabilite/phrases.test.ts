import { describe, expect, it } from 'vitest'

import type { Bougie, EntreeJournal } from '@/api/tracabilite'

import { decouperRoute, moyenneDuJour, phraseBougie, phraseEntree, phraseJour, vitesse } from './phrases'

/** Les montants utilisent des espaces insécables : on les compare en espaces simples. */
const simple = (texte: string) => texte.replace(/\s/g, ' ')
const F = ' F'

const BOUGIE: Bougie = {
  debut: '2026-12-07',
  ouverture: 100_000,
  cloture: 150_000,
  haut: 180_000,
  bas: 0,
  total: 412_000,
  meilleur_jour: '2026-12-08',
}

describe('phrases de la traçabilité', () => {
  it('raconte une semaine en une phrase', () => {
    expect(simple(phraseBougie(BOUGIE))).toBe(
      `Semaine du 7 déc : 412 000${F} encaissés. Meilleur jour : mardi (180 000${F}). Elle finit en hausse.`,
    )
    expect(phraseBougie({ ...BOUGIE, total: 0 })).toBe('Semaine du 7 déc : aucun encaissement.')
  })

  it('fait la moyenne sur les jours présents de la semaine', () => {
    const jours = ['2026-12-07', '2026-12-08'].map((jour) => ({ jour, entrant: 0, sortant: 0, nombre: 0 }))
    expect(moyenneDuJour(BOUGIE, jours)).toBe(206_000)
  })

  it('décrit un jour', () => {
    expect(phraseJour({ jour: '2026-12-09', entrant: 0, sortant: 0, nombre: 0 })).toBe(
      'Mercredi 9 déc : aucun mouvement.',
    )
  })

  it('décrit une action du journal', () => {
    const base: EntreeJournal = {
      quand: '2026-12-09T10:00:00Z',
      genre: 'paiement',
      auteur_nom: 'Awa',
      demande_id: 'd1',
      demande_reference: 'BC-1',
      sens: 'entrant',
      objet: 'acompte',
      montant: 24_000,
      moyen: 'wave',
    }
    expect(simple(phraseEntree(base))).toBe(`24 000${F} reçus (acompte) par Wave`)
    expect(phraseEntree({ ...base, genre: 'statut', nouveau_statut: 'ACCEPTEE' })).toMatch(/^Dossier passé à « /)
  })
})

describe('decouperRoute', () => {
  it('sépare la méthode, le chemin sans préfixe et la section', () => {
    expect(decouperRoute('GET /api/v1/utilisateurs/{utilisateur_id}/photo')).toEqual({
      methode: 'GET',
      chemin: '/utilisateurs/{utilisateur_id}/photo',
      section: 'utilisateurs',
    })
    expect(decouperRoute('POST /auth/connexion')).toEqual({
      methode: 'POST',
      chemin: '/auth/connexion',
      section: 'auth',
    })
  })

  it('range à part une adresse inconnue de l’API', () => {
    expect(decouperRoute('(adresse inconnue)')).toEqual({
      methode: '',
      chemin: '(adresse inconnue)',
      section: 'autres',
    })
  })

  it('accepte une route sans méthode', () => {
    expect(decouperRoute('/api/v1/demandes')).toEqual({ methode: '', chemin: '/demandes', section: 'demandes' })
  })
})

describe('vitesse', () => {
  it('dit Rapide, Correcte ou Lente', () => {
    expect(vitesse(100).mot).toBe('Rapide')
    expect(vitesse(600).mot).toBe('Correcte')
    expect(vitesse(1200).mot).toBe('Lente')
  })
})
