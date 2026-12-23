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
// La carte Leaflet n'a pas de sens dans jsdom : « Ma position » pose directement l'épingle.
vi.mock('@/composants/carte/ChoixPosition', () => ({
  ChoixPosition: ({ surChoix }: { surChoix: (choix: object) => void }) => (
    <button
      type="button"
      onClick={() => surChoix({ latitude: 5.359952, longitude: -3.971585, commune: 'cocody', pluscode: '6CQX8XR9+XM' })}
    >
      Ma position
    </button>
  ),
}))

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
  est_client: true,
  est_prestataire: false,
  a_code_secret: false,
  a_photo: false,
  entreprise: {
    id: 'e1',
    type_client: 'entreprise',
    nom: 'Maquis Chez Awa',
    commune: 'cocody',
    adresse: 'Riviera 2',
    contact_facturation: 'Comptabilité',
  },
}

function afficher(categorie?: 'plomberie') {
  const surEnvoyee = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FormulaireDemande moi={MOI} surEnvoyee={surEnvoyee} categorieInitiale={categorie} />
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

type Utilisateur = ReturnType<typeof userEvent.setup>

const continuer = (u: Utilisateur) => u.click(screen.getByRole('button', { name: 'Continuer' }))

/** Service, description, et arrivée à l'étape « Où ? ». */
async function jusquAuLieu(u: Utilisateur, service: string, description: string) {
  await u.click(screen.getByRole('radio', { name: service }))
  await u.type(await screen.findByLabelText('Que se passe-t-il ?'), description)
  await continuer(u)
  await screen.findByText('Où ?')
}

describe('FormulaireDemande', () => {
  it('avance d’une question à la fois, et exige une description utile', async () => {
    const { utilisateur } = afficher()
    expect(screen.getByRole('heading', { name: 'Quel service ?' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continuer' })).not.toBeInTheDocument()

    await utilisateur.click(screen.getByRole('radio', { name: 'Plomberie' }))
    expect(await screen.findByText('Décrivez le besoin')).toBeInTheDocument()
    await utilisateur.type(screen.getByLabelText('Que se passe-t-il ?'), 'Fuite')
    await continuer(utilisateur)

    expect(await screen.findByText(/Quelques mots de plus/)).toBeInTheDocument()
    expect(screen.getByText('Décrivez le besoin')).toBeInTheDocument()
  })

  it('garde la demande, sa photo et le lieu dans la file, même sans réseau', async () => {
    const { surEnvoyee, utilisateur } = afficher()

    await utilisateur.click(screen.getByRole('radio', { name: 'Plomberie' }))
    await utilisateur.type(await screen.findByLabelText('Que se passe-t-il ?'), 'Fuite sous l’évier de la cuisine')
    await utilisateur.upload(
      screen.getByLabelText('Ajouter des photos'),
      new File(['photo'], 'fuite.jpg', { type: 'image/jpeg' }),
    )
    expect(await screen.findByRole('button', { name: 'Retirer la photo' })).toBeInTheDocument()
    await continuer(utilisateur)

    await utilisateur.click(await screen.findByRole('button', { name: 'Ma position' }))
    await utilisateur.type(screen.getByLabelText('Quartier'), 'Riviera 2')
    await utilisateur.type(screen.getByLabelText('Repère'), 'près de la pharmacie')
    await continuer(utilisateur)

    await utilisateur.click(await screen.findByRole('radio', { name: /Urgente/ }))
    await continuer(utilisateur)

    expect(await screen.findByText('On vérifie ?')).toBeInTheDocument()
    expect(screen.getByText('1 photo')).toBeInTheDocument()
    expect(screen.getByText('Riviera 2 · près de la pharmacie')).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByRole('img', { name: /Demande/ })).toBeInTheDocument()
    await utilisateur.click(await screen.findByRole('button', { name: 'Retour à l’accueil' }))
    expect(surEnvoyee).toHaveBeenCalled()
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
          adresse: 'Riviera 2 · près de la pharmacie',
          contact_nom: 'Awa Koné',
          contact_telephone: '+2250700000000',
        },
      },
    })
  })

  it('demande une épingle ou un quartier quand le lieu est indiqué', async () => {
    const { utilisateur } = afficher()
    await jusquAuLieu(utilisateur, 'Électricité', 'Plus de courant dans la salle')
    await continuer(utilisateur)

    expect(await screen.findByText('Placez l’épingle ou donnez votre quartier')).toBeInTheDocument()
    expect(screen.getByText('Où ?')).toBeInTheDocument()
  })

  it('accepte une demande sans lieu, à préciser plus tard', async () => {
    const { utilisateur } = afficher()
    await jusquAuLieu(utilisateur, 'Climatisation', 'Le climatiseur coule et fait du bruit')
    await utilisateur.click(screen.getByLabelText('Indiquer le lieu exact maintenant'))
    await continuer(utilisateur)
    await continuer(utilisateur)
    expect(await screen.findByText('Lieu exact plus tard')).toBeInTheDocument()
    await utilisateur.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByRole('img', { name: /Demande/ })).toBeInTheDocument()
    expect(await baseEnvois.envois.count()).toBe(1)
  })

  it('commence à la description quand le service est déjà choisi', async () => {
    afficher('plomberie')
    expect(await screen.findByLabelText('Que se passe-t-il ?')).toBeInTheDocument()
    expect(screen.getByText('2/5')).toBeInTheDocument()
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
    const { utilisateur } = afficher()

    await utilisateur.click(screen.getByRole('radio', { name: 'Plomberie' }))
    await utilisateur.type(await screen.findByLabelText('Que se passe-t-il ?'), 'Chasse d’eau qui fuit en continu')
    await utilisateur.upload(
      screen.getByLabelText('Ajouter des photos'),
      new File(['photo'], 'wc.jpg', { type: 'image/jpeg' }),
    )
    await screen.findByRole('button', { name: 'Retirer la photo' })
    await continuer(utilisateur)
    await screen.findByText('Où ?')
    await utilisateur.click(screen.getByLabelText('Indiquer le lieu exact maintenant'))
    await continuer(utilisateur)
    await continuer(utilisateur)
    await utilisateur.click(await screen.findByRole('button', { name: 'Envoyer la demande' }))

    await vi.waitFor(async () => expect(await baseEnvois.envois.count()).toBe(0))
    expect(chemins).toEqual(['demande', 'photo'])
  })
})
