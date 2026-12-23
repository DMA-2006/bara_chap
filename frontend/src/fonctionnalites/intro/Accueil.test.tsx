import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { dejaVu } from '@/fonctionnalites/guidage/memoire'
import { afficherAvecRouteur } from '@/test/routeur'

import { Accueil } from './Accueil'
import { SUJET_INTRO } from './contenu'

vi.mock('@/fonctionnalites/accueil/PageAccueil', () => ({ PageAccueil: () => <p>Le site</p> }))

beforeEach(() => localStorage.clear())

describe('première ouverture', () => {
  it('montre l’introduction, puis l’écran de départ, et s’en souvient', async () => {
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Accueil />)

    expect(screen.getByRole('heading', { name: /Une panne/ })).toBeInTheDocument()
    for (let i = 0; i < 3; i++) await utilisateur.click(screen.getByRole('button', { name: /Suivant/ }))
    await utilisateur.click(screen.getByRole('button', { name: 'Commencer' }))

    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute('href', '/inscription')
    expect(screen.getByRole('link', { name: 'J’ai déjà un compte' })).toHaveAttribute('href', '/connexion')
    expect(dejaVu(SUJET_INTRO)).toBe(true)

    await utilisateur.click(screen.getByRole('button', { name: 'Voir sans compte' }))
    expect(screen.getByText('Le site')).toBeInTheDocument()
  })

  it('« Passer » va droit à l’écran de départ', async () => {
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Accueil />)
    await utilisateur.click(screen.getByRole('button', { name: 'Passer' }))
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toBeInTheDocument()
  })

  it('à la visite suivante, l’introduction ne revient pas : l’écran de départ s’affiche', async () => {
    localStorage.setItem(`barachap:vu:${SUJET_INTRO}`, '1')
    await afficherAvecRouteur(<Accueil />)
    expect(screen.queryByRole('heading', { name: /Une panne/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toBeInTheDocument()
    expect(screen.queryByText('Le site')).not.toBeInTheDocument()
  })

  it('les tests de bout en bout, guidage coupé, arrivent sur le site', async () => {
    localStorage.setItem('barachap:guidage:desactive', '1')
    await afficherAvecRouteur(<Accueil />)
    expect(screen.getByText('Le site')).toBeInTheDocument()
  })
})
