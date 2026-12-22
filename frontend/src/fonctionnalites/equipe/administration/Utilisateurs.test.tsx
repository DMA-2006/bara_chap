import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import type { UtilisateurAdmin } from '@/api/administration'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { Utilisateurs } from './Utilisateurs'

const compte = (id: string, nom: string, role: UtilisateurAdmin['role'], actif = true): UtilisateurAdmin => ({
  id,
  nom,
  role,
  actif,
  email: `${id}@exemple.ci`,
  telephone: '+2250700000001',
  cree_le: '2026-12-01T10:00:00Z',
})

const MOI = compte('moi', 'Awa Admin', 'admin')
const KOFFI = compte('koffi', 'Koffi Client', 'client')

function brancher(lignes: UtilisateurAdmin[] = [MOI, KOFFI]) {
  const appels = { listes: [] as URLSearchParams[], envois: [] as unknown[], modifications: [] as unknown[] }
  serveur.use(
    http.get(url('/api/v1/moi'), () => HttpResponse.json({ utilisateur: { id: 'moi' } })),
    http.get(url('/api/v1/admin/utilisateurs/comptes'), () =>
      HttpResponse.json({ total: 4, par_role: { client: 2, reparateur: 1, operateur: 0, admin: 1 }, desactives: 0 }),
    ),
    http.get(url('/api/v1/admin/utilisateurs'), ({ request }) => {
      appels.listes.push(new URL(request.url).searchParams)
      return HttpResponse.json(lignes)
    }),
    http.post(url('/api/v1/admin/utilisateurs'), async ({ request }) => {
      const corps = (await request.json()) as Record<string, string>
      appels.envois.push(corps)
      return HttpResponse.json({ ...compte('nouveau', corps.nom!, 'operateur'), email: corps.email }, { status: 201 })
    }),
    http.patch(url('/api/v1/admin/utilisateurs/:id'), async ({ request, params }) => {
      const corps = (await request.json()) as Partial<UtilisateurAdmin>
      appels.modifications.push({ id: params.id, ...corps })
      const avant = lignes.find((u) => u.id === params.id)!
      return HttpResponse.json({ ...avant, ...corps })
    }),
  )
  return appels
}

describe('Utilisateurs', () => {
  it('liste les comptes et filtre par rôle en repartant de la première page', async () => {
    const appels = brancher()
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Utilisateurs />)

    expect(await screen.findByText('Koffi Client')).toBeInTheDocument()
    expect(appels.listes[0]?.get('limite')).toBe('31')
    expect(appels.listes[0]?.get('role')).toBeNull()

    await utilisateur.click(screen.getByRole('radio', { name: 'Opérateurs' }))
    await vi.waitFor(() => expect(appels.listes.at(-1)?.get('role')).toBe('operateur'))
    expect(appels.listes.at(-1)?.get('decalage')).toBe('0')
  })

  it('propose la page suivante quand le back renvoie une ligne de plus', async () => {
    const appels = brancher(Array.from({ length: 31 }, (_, i) => compte(`u${i}`, `Compte ${i}`, 'client')))
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Utilisateurs />)

    expect(await screen.findByText('Compte 29')).toBeInTheDocument()
    expect(screen.queryByText('Compte 30')).not.toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: /Suivante/ }))
    await vi.waitFor(() => expect(appels.listes.at(-1)?.get('decalage')).toBe('30'))
  })

  it('ajoute un opérateur avec un numéro normalisé', async () => {
    const appels = brancher()
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Utilisateurs />)

    await utilisateur.click(await screen.findByRole('button', { name: /Ajouter à l’équipe/ }))
    const feuille = screen.getByRole('dialog', { name: 'Ajouter à l’équipe' })
    await utilisateur.type(within(feuille).getByLabelText('Nom complet'), 'Yao Opérateur')
    await utilisateur.type(within(feuille).getByLabelText('Adresse e-mail'), 'Yao@Barachap.ci')
    await utilisateur.type(within(feuille).getByLabelText('Téléphone'), '07 01 02 03 04')
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Créer le compte' }))

    expect(await screen.findByText(/Compte opérateur créé pour Yao Opérateur/)).toBeInTheDocument()
    expect(appels.envois).toEqual([
      { nom: 'Yao Opérateur', email: 'yao@barachap.ci', telephone: '+2250701020304', role: 'operateur' },
    ])
  })

  it('désactive un autre compte, mais pas le sien', async () => {
    const appels = brancher()
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Utilisateurs />)

    await utilisateur.click(await screen.findByRole('button', { name: /Awa Admin/ }))
    expect(await screen.findByText(/vous ne pouvez pas le désactiver/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Désactiver le compte' })).not.toBeInTheDocument()

    await utilisateur.click(screen.getByRole('button', { name: /Koffi Client/ }))
    await utilisateur.click(await screen.findByRole('button', { name: 'Désactiver le compte' }))

    expect(await screen.findByRole('button', { name: 'Réactiver le compte' })).toBeInTheDocument()
    expect(appels.modifications).toEqual([{ id: 'koffi', actif: false }])
  })
})
