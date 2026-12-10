import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fermerSession, jetonCourant } from '@/lib/session'
import { serveur, url } from '@/test/serveur'

import { FormulaireConnexion } from './FormulaireConnexion'
import { afficher, UTILISATEUR } from './test-acces'

beforeEach(fermerSession)

describe('FormulaireConnexion', () => {
  it('connecte avec adresse et mot de passe', async () => {
    let corps: unknown
    serveur.use(
      http.post(url('/api/v1/auth/connexion'), async ({ request }) => {
        corps = await request.json()
        return HttpResponse.json({ inscription_requise: false, jeton: 'jeton-awa', utilisateur: UTILISATEUR })
      }),
    )
    const { onConnecte, utilisateur } = afficher((surConnexion) => <FormulaireConnexion onConnecte={surConnexion} />)

    await utilisateur.type(screen.getByLabelText('Adresse e-mail'), ' Awa@Exemple.CI ')
    await utilisateur.type(screen.getByLabelText('Mot de passe'), 'Lagune2026')
    await utilisateur.click(screen.getByRole('button', { name: 'Se connecter' }))

    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledOnce())
    expect(corps).toEqual({ email: 'awa@exemple.ci', mot_de_passe: 'Lagune2026' })
    expect(jetonCourant()).toBe('jeton-awa')
  })

  it('affiche le refus du back sans connecter', async () => {
    serveur.use(
      http.post(url('/api/v1/auth/connexion'), () =>
        HttpResponse.json(
          { detail: 'Adresse e-mail ou mot de passe incorrect', code: 'identifiants_invalides' },
          { status: 401 },
        ),
      ),
    )
    const { onConnecte, utilisateur } = afficher((surConnexion) => <FormulaireConnexion onConnecte={surConnexion} />)

    await utilisateur.type(screen.getByLabelText('Adresse e-mail'), 'awa@exemple.ci')
    await utilisateur.type(screen.getByLabelText('Mot de passe'), 'Mauvais2026')
    await utilisateur.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Adresse e-mail ou mot de passe incorrect')
    expect(onConnecte).not.toHaveBeenCalled()
    expect(jetonCourant()).toBeNull()
  })

  it('demande les deux champs avant d’appeler le back', async () => {
    const { utilisateur } = afficher((surConnexion) => <FormulaireConnexion onConnecte={surConnexion} />)
    await utilisateur.click(screen.getByRole('button', { name: 'Se connecter' }))
    expect(await screen.findByText('Saisissez votre mot de passe')).toBeInTheDocument()
  })

  it('affiche le mot de passe à la demande', async () => {
    const { utilisateur } = afficher((surConnexion) => <FormulaireConnexion onConnecte={surConnexion} />)
    const champ = screen.getByLabelText('Mot de passe')
    expect(champ).toHaveAttribute('type', 'password')
    await utilisateur.click(screen.getByRole('button', { name: 'Afficher le mot de passe' }))
    expect(champ).toHaveAttribute('type', 'text')
  })
})
