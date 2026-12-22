import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { LigneMotDePasse } from './MotDePasse'

async function ouvrir() {
  await afficherAvecRouteur(<LigneMotDePasse />)
  const u = userEvent.setup()
  await u.click(await screen.findByRole('button', { name: /Mot de passe/ }))
  return u
}

async function remplir(u: ReturnType<typeof userEvent.setup>, ancien: string, nouveau = 'Plateau2027') {
  if (ancien) await u.type(screen.getByLabelText('Mot de passe actuel'), ancien)
  await u.type(screen.getByLabelText('Nouveau mot de passe'), nouveau)
  await u.type(screen.getByLabelText('Confirmez le nouveau mot de passe'), nouveau)
  await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
}

describe('LigneMotDePasse', () => {
  it('change le mot de passe sans déconnecter', async () => {
    const corps: unknown[] = []
    serveur.use(
      http.put(url('/api/v1/moi/mot-de-passe'), async ({ request }) => {
        corps.push(await request.json())
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const u = await ouvrir()
    await remplir(u, 'Lagune2026')

    expect(await screen.findByText('Vos autres appareils sont déconnectés.')).toBeInTheDocument()
    expect(corps).toEqual([{ ancien: 'Lagune2026', nouveau: 'Plateau2027' }])
  })

  it('envoie un ancien vide pour un compte sans mot de passe', async () => {
    const corps: unknown[] = []
    serveur.use(
      http.put(url('/api/v1/moi/mot-de-passe'), async ({ request }) => {
        corps.push(await request.json())
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const u = await ouvrir()
    await remplir(u, '')
    await screen.findByText('Vos autres appareils sont déconnectés.')
    expect(corps).toEqual([{ ancien: null, nouveau: 'Plateau2027' }])
  })

  it('signale un ancien mot de passe faux sous le champ', async () => {
    serveur.use(
      http.put(url('/api/v1/moi/mot-de-passe'), () =>
        HttpResponse.json({ detail: 'Mot de passe actuel incorrect', code: 'mot_de_passe_incorrect' }, { status: 403 }),
      ),
    )
    const u = await ouvrir()
    await remplir(u, 'Mauvais2026')
    const champ = screen.getByLabelText('Mot de passe actuel')
    await screen.findByText('Mot de passe actuel incorrect')
    expect(champ).toHaveAttribute('aria-invalid', 'true')
  })

  it('refuse un nouveau mot de passe trop faible ou mal confirmé, sans appel', async () => {
    let appels = 0
    serveur.use(
      http.put(url('/api/v1/moi/mot-de-passe'), () => {
        appels += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const u = await ouvrir()
    await remplir(u, 'Lagune2026', 'court')
    const dialogue = screen.getByRole('dialog')
    expect(await within(dialogue).findByText('8 caractères au moins')).toBeInTheDocument()
    expect(appels).toBe(0)
  })
})
