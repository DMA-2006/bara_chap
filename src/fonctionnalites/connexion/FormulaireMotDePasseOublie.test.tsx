import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fermerSession, jetonCourant } from '@/lib/session'
import { serveur, url } from '@/test/serveur'

import { FormulaireMotDePasseOublie } from './FormulaireMotDePasseOublie'
import { afficher, UTILISATEUR } from './test-acces'

beforeEach(async () => {
  await fermerSession()
  serveur.use(
    http.post(url('/api/v1/auth/code'), () => HttpResponse.json({ detail: 'Code envoyé par e-mail' }, { status: 202 })),
  )
})

describe('FormulaireMotDePasseOublie', () => {
  it('envoie le code et le nouveau mot de passe, puis connecte', async () => {
    let corps: unknown
    serveur.use(
      http.post(url('/api/v1/auth/mot-de-passe'), async ({ request }) => {
        corps = await request.json()
        return HttpResponse.json({ inscription_requise: false, jeton: 'jeton-awa', utilisateur: UTILISATEUR })
      }),
    )
    const { onConnecte, utilisateur } = afficher((surConnexion) => (
      <FormulaireMotDePasseOublie onConnecte={surConnexion} />
    ))

    await utilisateur.type(screen.getByLabelText('Adresse e-mail'), 'awa@exemple.ci')
    await utilisateur.click(screen.getByRole('button', { name: 'Recevoir un code' }))
    await utilisateur.type(await screen.findByLabelText('Code reçu'), '123456')
    await utilisateur.type(screen.getByLabelText('Nouveau mot de passe'), 'Nouveau2027')
    await utilisateur.type(screen.getByLabelText('Confirmez le mot de passe'), 'Nouveau2027')
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer et me connecter' }))

    await vi.waitFor(() => expect(onConnecte).toHaveBeenCalledOnce())
    expect(corps).toEqual({ email: 'awa@exemple.ci', code: '123456', mot_de_passe: 'Nouveau2027' })
    expect(jetonCourant()).toBe('jeton-awa')
  })

  it('affiche un code refusé', async () => {
    serveur.use(
      http.post(url('/api/v1/auth/mot-de-passe'), () =>
        HttpResponse.json({ detail: 'Code invalide ou expiré', code: 'code_invalide' }, { status: 400 }),
      ),
    )
    const { onConnecte, utilisateur } = afficher((surConnexion) => (
      <FormulaireMotDePasseOublie onConnecte={surConnexion} />
    ))
    await utilisateur.type(screen.getByLabelText('Adresse e-mail'), 'awa@exemple.ci')
    await utilisateur.click(screen.getByRole('button', { name: 'Recevoir un code' }))
    await utilisateur.type(await screen.findByLabelText('Code reçu'), '000000')
    await utilisateur.type(screen.getByLabelText('Nouveau mot de passe'), 'Nouveau2027')
    await utilisateur.type(screen.getByLabelText('Confirmez le mot de passe'), 'Nouveau2027')
    await utilisateur.click(screen.getByRole('button', { name: 'Enregistrer et me connecter' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Code invalide ou expiré')
    expect(onConnecte).not.toHaveBeenCalled()
  })
})
