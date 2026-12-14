import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { MonCompte } from '@/api/types'
import { baseEnvois, MARQUE_PARENT } from '@/lib/file-envoi'
import { serveur, url } from '@/test/serveur'

import { FormulaireDemande } from './FormulaireDemande'

// La compression passe par un canvas, absent de jsdom : on garde la photo telle quelle.
vi.mock('@/lib/photo', () => ({ compresserPhoto: async (photo: File) => photo }))

const MOI: MonCompte = {
  utilisateur: {
    id: 'u1',
    email: 'awa@exemple.ci',
    telephone: '+2250700000000',
    nom: 'Awa Koné',
    role: 'client',
    actif: true,
    cree_le: '2026-12-01T08:00:00Z',
  },
  entreprise: {
    id: 'e1',
    nom: 'Maquis Chez Awa',
    commune: 'cocody',
    adresse: 'Riviera 2',
    contact_facturation: 'Comptabilité',
  },
}

function afficher() {
  const surEnvoyee = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FormulaireDemande moi={MOI} surEnvoyee={surEnvoyee} />
    </QueryClientProvider>,
  )
  return { surEnvoyee, utilisateur: userEvent.setup() }
}

beforeEach(async () => {
  await baseEnvois.envois.clear()
  // Hors ligne par défaut : la file garde tout. Un test qui veut l'envoi déclare ses routes.
  serveur.use(http.all('*', () => HttpResponse.error()))
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (succes: PositionCallback) =>
        succes({ coords: { latitude: 5.3599517, longitude: -3.9715851, accuracy: 12 } } as GeolocationPosition),
    },
  })
})

describe('FormulaireDemande', () => {
  it('exige le type de travaux et une description utile', async () => {
    const { surEnvoyee, utilisateur } = afficher()

    await utilisateur.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByText('Choisissez le type de travaux')).toBeInTheDocument()
    expect(screen.getByText(/Décrivez la panne en quelques mots/)).toBeInTheDocument()
    expect(surEnvoyee).not.toHaveBeenCalled()
  })

  it('garde la demande, sa photo et le lieu dans la file, même sans réseau', async () => {
    const { surEnvoyee, utilisateur } = afficher()

    await utilisateur.click(screen.getByRole('radio', { name: 'Plomberie' }))
    await utilisateur.type(screen.getByLabelText('Que se passe-t-il ?'), 'Fuite sous l’évier de la cuisine')
    await utilisateur.click(screen.getByRole('radio', { name: /Urgente/ }))
    await utilisateur.upload(
      screen.getByLabelText('Ajouter des photos'),
      new File(['photo'], 'fuite.jpg', { type: 'image/jpeg' }),
    )
    expect(await screen.findByRole('button', { name: 'Retirer la photo' })).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Utiliser ma position actuelle' }))
    expect(await screen.findByText('Position enregistrée')).toBeInTheDocument()
    await utilisateur.type(screen.getByLabelText('Adresse ou repères'), 'Riviera 2, près de la pharmacie')
    await utilisateur.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    await vi.waitFor(() => expect(surEnvoyee).toHaveBeenCalledOnce())
    const [demande, photo, lieu] = await baseEnvois.envois.orderBy('cree_le').toArray()
    expect(demande).toMatchObject({
      nature: 'demande',
      chemin: '/api/v1/demandes',
      corps: {
        type: 'json',
        donnees: {
          categorie: 'plomberie',
          urgence: 'urgente',
          description: 'Fuite sous l’évier de la cuisine',
          commune: 'cocody',
          cle_envoi: demande!.cle_envoi,
        },
      },
    })
    expect(photo).toMatchObject({
      nature: 'piece',
      parent: demande!.cle_envoi,
      chemin: `/api/v1/demandes/${MARQUE_PARENT}/pieces-jointes`,
    })
    expect(lieu).toMatchObject({
      nature: 'lieu',
      methode: 'PUT',
      parent: demande!.cle_envoi,
      corps: {
        type: 'json',
        donnees: {
          latitude: 5.359952,
          longitude: -3.971585,
          adresse: 'Riviera 2, près de la pharmacie',
          contact_nom: 'Awa Koné',
          contact_telephone: '+2250700000000',
        },
      },
    })
  })

  it('demande une position ou une adresse quand le lieu est indiqué', async () => {
    const { surEnvoyee, utilisateur } = afficher()

    await utilisateur.click(screen.getByRole('radio', { name: 'Électricité' }))
    await utilisateur.type(screen.getByLabelText('Que se passe-t-il ?'), 'Plus de courant dans la salle')
    await utilisateur.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByText('Donnez votre position ou une adresse')).toBeInTheDocument()
    expect(surEnvoyee).not.toHaveBeenCalled()
  })

  it('accepte une demande sans lieu, à préciser plus tard', async () => {
    const { surEnvoyee, utilisateur } = afficher()

    await utilisateur.click(screen.getByRole('radio', { name: 'Climatisation' }))
    await utilisateur.type(screen.getByLabelText('Que se passe-t-il ?'), 'Le climatiseur coule et fait du bruit')
    await utilisateur.click(screen.getByLabelText(/Indiquer le lieu exact maintenant/))
    await utilisateur.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    await vi.waitFor(() => expect(surEnvoyee).toHaveBeenCalledOnce())
    expect(await baseEnvois.envois.count()).toBe(1)
  })

  it('envoie la demande puis la photo avec son identifiant quand le réseau est là', async () => {
    const chemins: string[] = []
    serveur.use(
      http.post(url('/api/v1/demandes'), () => {
        chemins.push('demande')
        return HttpResponse.json({ id: 'd-1' }, { status: 201 })
      }),
      http.post(url('/api/v1/demandes/d-1/pieces-jointes'), () => {
        chemins.push('photo')
        return HttpResponse.json({ id: 'p-1' }, { status: 201 })
      }),
    )
    const { surEnvoyee, utilisateur } = afficher()

    await utilisateur.click(screen.getByRole('radio', { name: 'Plomberie' }))
    await utilisateur.type(screen.getByLabelText('Que se passe-t-il ?'), 'Chasse d’eau qui fuit en continu')
    await utilisateur.click(screen.getByLabelText(/Indiquer le lieu exact maintenant/))
    await utilisateur.upload(
      screen.getByLabelText('Ajouter des photos'),
      new File(['photo'], 'wc.jpg', { type: 'image/jpeg' }),
    )
    await screen.findByRole('button', { name: 'Retirer la photo' })
    await utilisateur.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    await vi.waitFor(() => expect(surEnvoyee).toHaveBeenCalledOnce())
    await vi.waitFor(async () => expect(await baseEnvois.envois.count()).toBe(0))
    expect(chemins).toEqual(['demande', 'photo'])
  })
})
