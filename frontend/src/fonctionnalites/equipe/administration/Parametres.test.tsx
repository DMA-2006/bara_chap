import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { Parametre } from '@/api/administration'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { Parametres } from './Parametres'

const PARAMETRES: Parametre[] = [
  { cle: 'marge_min_taux', valeur: 200, description: 'Marge minimale', modifie_le: null, minimum: 0, maximum: 700 },
  {
    cle: 'garantie_jours',
    valeur: 30,
    description: 'Durée de la garantie',
    modifie_le: null,
    minimum: 0,
    maximum: 365,
  },
  {
    cle: 'cible_demandes_par_mois',
    valeur: 100,
    description: 'Demandes visées par mois',
    modifie_le: null,
    minimum: 0,
    maximum: 1_000_000,
  },
]

function brancher(reponsePut?: () => Response) {
  const envois: unknown[] = []
  serveur.use(
    http.get(url('/api/v1/admin/parametres'), () => HttpResponse.json(PARAMETRES)),
    http.put(url('/api/v1/admin/parametres/:cle'), async ({ request, params }) => {
      const corps = (await request.json()) as { valeur: number }
      envois.push({ cle: params.cle, ...corps })
      if (reponsePut) return reponsePut()
      const avant = PARAMETRES.find((p) => p.cle === params.cle)!
      return HttpResponse.json({ ...avant, valeur: corps.valeur, modifie_le: '2026-12-21T09:00:00Z' })
    }),
  )
  return envois
}

describe('Parametres', () => {
  it('range les paramètres par rubrique, avec leur unité', async () => {
    brancher()
    await afficherAvecRouteur(<Parametres />)

    expect(await screen.findByRole('heading', { name: 'Argent' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Délais et relances' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Objectifs' })).toBeInTheDocument()
    expect(screen.getByText('20 %')).toBeInTheDocument()
    expect(screen.getByText('30 jours')).toBeInTheDocument()
  })

  it('saisit un taux en pour cent et l’envoie en pour mille', async () => {
    const envois = brancher()
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Parametres />)

    await utilisateur.click(await screen.findByRole('button', { name: /Marge minimale/ }))
    const feuille = screen.getByRole('dialog', { name: 'Marge minimale' })
    const champ = within(feuille).getByLabelText('Nouvelle valeur (%)')
    await utilisateur.clear(champ)
    await utilisateur.type(champ, '22,5')
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('22,5 %')).toBeInTheDocument()
    expect(envois).toEqual([{ cle: 'marge_min_taux', valeur: 225 }])
  })

  it('change la valeur avec + et −, et montre avant → après', async () => {
    const envois = brancher()
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Parametres />)

    await utilisateur.click(await screen.findByRole('button', { name: /Durée de la garantie/ }))
    const feuille = screen.getByRole('dialog', { name: 'Durée de la garantie' })
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Augmenter' }))
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Augmenter' }))
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Diminuer' }))
    expect(within(feuille).getByText('31 jours', { selector: 'strong' })).toBeInTheDocument()
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Enregistrer' }))

    expect(envois).toEqual([{ cle: 'garantie_jours', valeur: 31 }])
  })

  it('refuse une saisie invalide sans appeler le back, et montre le refus du back', async () => {
    const envois = brancher(() =>
      HttpResponse.json({ code: 'valeur_hors_bornes', detail: 'Valeur attendue entre 0 et 365' }, { status: 422 }),
    )
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<Parametres />)

    await utilisateur.click(await screen.findByRole('button', { name: /Durée de la garantie/ }))
    const feuille = screen.getByRole('dialog', { name: 'Durée de la garantie' })
    const champ = within(feuille).getByLabelText('Nouvelle valeur (jours)')
    await utilisateur.clear(champ)
    await utilisateur.type(champ, '2,5')
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Enregistrer' }))
    expect(within(feuille).getByText('Un nombre entier de jours')).toBeInTheDocument()
    expect(envois).toEqual([])

    await utilisateur.clear(champ)
    await utilisateur.type(champ, '400')
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Enregistrer' }))
    expect(
      within(feuille).getByText('Entre 0 jour et 365 jours', { selector: '[role="alert"], p, span' }),
    ).toBeInTheDocument()
    expect(envois).toEqual([])

    await utilisateur.clear(champ)
    await utilisateur.type(champ, '40')
    await utilisateur.click(within(feuille).getByRole('button', { name: 'Enregistrer' }))
    expect(await within(feuille).findByText('Valeur attendue entre 0 et 365')).toBeInTheDocument()
  })
})
