import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { Tache } from '@/api/administration'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { Taches } from './Taches'

const A_L_HEURE: Tache = {
  nom: 'purger',
  description: 'Effacer les codes de connexion périmés',
  en_retard: false,
  debut_le: '2026-12-21T09:00:00Z',
  fin_le: '2026-12-21T09:00:01Z',
  reussie_le: '2026-12-21T09:00:01Z',
  traites: 4,
  echecs: 0,
  erreur: null,
}

const EN_ECHEC: Tache = {
  ...A_L_HEURE,
  nom: 'relancer-impayes',
  description: 'Envoyer les relances de paiement',
  en_retard: true,
  echecs: 2,
  erreur: 'SMTPAuthenticationError',
}

const JAMAIS: Tache = { nom: 'expirer-devis', description: 'Clore les devis échus', en_retard: true }

describe('Taches', () => {
  it('dit que tout va bien quand aucune tâche n’est en retard', async () => {
    serveur.use(http.get(url('/api/v1/admin/taches'), () => HttpResponse.json([A_L_HEURE])))
    await afficherAvecRouteur(<Taches />)
    expect(await screen.findByText(/Toutes les tâches ont réussi/)).toBeInTheDocument()
  })

  it('signale les tâches en retard, leur erreur et celles qui n’ont jamais tourné', async () => {
    serveur.use(http.get(url('/api/v1/admin/taches'), () => HttpResponse.json([A_L_HEURE, EN_ECHEC, JAMAIS])))
    await afficherAvecRouteur(<Taches />)

    expect(await screen.findByText(/2 tâches sans réussite depuis plus d’une heure/)).toBeInTheDocument()
    expect(screen.getByText('SMTPAuthenticationError')).toBeInTheDocument()
    expect(screen.getByText('N’a encore jamais tourné.')).toBeInTheDocument()
  })
})
