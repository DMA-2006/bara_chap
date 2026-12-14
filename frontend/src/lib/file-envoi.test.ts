import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { serveur, url } from '@/test/serveur'

import {
  abandonnerEnvoi,
  baseEnvois,
  type Envoi,
  type Expediteur,
  expedierParFetch,
  MARQUE_PARENT,
  mettreEnFile,
  surEnvoiAbouti,
  traiterFile,
} from './file-envoi'
import { ouvrirSession } from './session'

const CHEMIN = '/api/v1/demandes/d1/messages'

function reponse(statut: number, corps: unknown = {}): Response {
  return new Response(JSON.stringify(corps), { status: statut, headers: { 'Content-Type': 'application/json' } })
}

function message(donnees: Record<string, unknown> = {}) {
  return mettreEnFile({ chemin: CHEMIN, corps: { type: 'json', donnees }, libelle: 'Message', nature: 'message' })
}

async function lireFile(): Promise<Envoi[]> {
  return baseEnvois.envois.orderBy('cree_le').toArray()
}

beforeEach(async () => {
  await baseEnvois.envois.clear()
})

describe('mettreEnFile', () => {
  it('donne à chaque création sa propre cle_envoi, jointe au corps', async () => {
    const a = await message({ contenu: 'Bonjour' })
    const b = await message({ contenu: 'Bonjour' })

    expect(a.cle_envoi).not.toBe(b.cle_envoi)
    expect(a.corps).toEqual({ type: 'json', donnees: { contenu: 'Bonjour', cle_envoi: a.cle_envoi } })
    expect(b.cree_le).toBeGreaterThan(a.cree_le)
  })

  it('met la cle_envoi dans les champs du formulaire pour un fichier', async () => {
    const envoi = await mettreEnFile({
      chemin: CHEMIN,
      corps: { type: 'formulaire', champs: {}, fichier: { champ: 'fichier', blob: new Blob(['x']), nom: 'a.jpg' } },
      libelle: 'Photo',
      nature: 'piece',
    })
    expect(envoi.corps.type === 'formulaire' && envoi.corps.champs.cle_envoi).toBe(envoi.cle_envoi)
  })

  it('poste sans cle_envoi quand le back reconnaît déjà le geste (démarrer, terminer)', async () => {
    const envoi = await mettreEnFile({
      chemin: '/api/v1/moi/interventions/i1/demarrer',
      corps: { type: 'json', donnees: {} },
      libelle: 'Début des travaux',
      nature: 'etape',
      sansCle: true,
    })
    expect(envoi.methode).toBe('POST')
    expect(envoi.corps).toEqual({ type: 'json', donnees: {} })
    expect(envoi).not.toHaveProperty('sansCle')
  })

  it("n'ajoute pas de cle_envoi à un PUT (le back refuse les champs en trop)", async () => {
    const envoi = await mettreEnFile({
      methode: 'PUT',
      chemin: '/api/v1/demandes/d1/localisation',
      corps: { type: 'json', donnees: { adresse: 'Riviera' } },
      libelle: 'Lieu',
      nature: 'lieu',
    })
    expect(envoi.corps).toEqual({ type: 'json', donnees: { adresse: 'Riviera' } })
  })
})

describe('traiterFile', () => {
  it('retire de la file ce qui est arrivé, dans l’ordre de création', async () => {
    const premier = await message({ n: 1 })
    const second = await message({ n: 2 })
    const vus: string[] = []
    const expedier: Expediteur = async (envoi) => {
      vus.push(envoi.cle_envoi)
      return reponse(201)
    }

    expect(await traiterFile(expedier)).toEqual({ envoyes: 2, refuses: 0, restants: 0 })
    expect(vus).toEqual([premier.cle_envoi, second.cle_envoi])
    expect(await lireFile()).toEqual([])
  })

  it('garde tout sans réseau et s’arrête au premier échec', async () => {
    await message()
    await message()
    const expedier = vi.fn<Expediteur>().mockRejectedValue(new TypeError('Failed to fetch'))

    expect(await traiterFile(expedier)).toEqual({ envoyes: 0, refuses: 0, restants: 2 })
    expect(expedier).toHaveBeenCalledTimes(1)
    const file = await lireFile()
    expect(file.map((envoi) => [envoi.etat, envoi.tentatives])).toEqual([
      ['en_attente', 1],
      ['en_attente', 0],
    ])
  })

  it('renvoie la même cle_envoi au passage suivant (le back dédoublonne)', async () => {
    const envoi = await message()
    const cles: unknown[] = []
    const expedier = vi
      .fn<Expediteur>()
      .mockImplementationOnce(async () => {
        throw new TypeError('Failed to fetch')
      })
      .mockImplementation(async (e) => {
        cles.push(e.corps.type === 'json' && e.corps.donnees.cle_envoi)
        return reponse(200)
      })

    await traiterFile(expedier)
    await traiterFile(expedier)

    expect(cles).toEqual([envoi.cle_envoi])
    expect(await lireFile()).toEqual([])
  })

  it('réessaiera plus tard après une erreur passagère', async () => {
    await message()
    await traiterFile(async () => reponse(503, { detail: 'Serveur très sollicité', code: 'serveur_sature' }))

    expect((await lireFile())[0]).toMatchObject({ etat: 'en_attente', tentatives: 1 })
  })

  it('marque refusé un envoi que le back rejette, sans bloquer les suivants', async () => {
    await message({ n: 1 })
    await message({ n: 2 })
    const expedier: Expediteur = async (envoi) =>
      envoi.corps.type === 'json' && envoi.corps.donnees.n === 1
        ? reponse(409, { detail: 'Demande close', code: 'statut_incompatible' })
        : reponse(201)

    expect(await traiterFile(expedier)).toEqual({ envoyes: 1, refuses: 1, restants: 0 })
    expect(await lireFile()).toEqual([
      expect.objectContaining({ etat: 'refuse', erreur: { code: 'statut_incompatible', message: 'Demande close' } }),
    ])
  })

  it('ne lance qu’un passage à la fois', async () => {
    await message()
    const expedier = vi.fn<Expediteur>().mockResolvedValue(reponse(201))

    await Promise.all([traiterFile(expedier), traiterFile(expedier)])

    expect(expedier).toHaveBeenCalledTimes(1)
  })

  it('prévient les écouteurs de chaque envoi abouti, avec la réponse', async () => {
    const envoi = await message()
    const recus: unknown[] = []
    const arreter = surEnvoiAbouti((e, corps) => recus.push([e.cle_envoi, corps]))

    await traiterFile(async () => reponse(201, { numero: 1 }))
    arreter()

    expect(recus).toEqual([[envoi.cle_envoi, { numero: 1 }]])
  })
})

describe('envois liés à une demande pas encore créée', () => {
  async function demandeAvecPhoto() {
    const demande = await mettreEnFile({
      chemin: '/api/v1/demandes',
      corps: { type: 'json', donnees: { description: 'Fuite' } },
      libelle: 'Demande',
      nature: 'demande',
    })
    const photo = await mettreEnFile({
      chemin: `/api/v1/demandes/${MARQUE_PARENT}/pieces-jointes`,
      corps: { type: 'formulaire', champs: {}, fichier: { champ: 'fichier', blob: new Blob(['x']), nom: 'a.jpg' } },
      libelle: 'Photo',
      nature: 'piece',
      parent: demande.cle_envoi,
    })
    return { demande, photo }
  }

  it("envoie la photo avec l'identifiant donné par le serveur à la demande", async () => {
    await demandeAvecPhoto()
    const chemins: string[] = []
    const expedier: Expediteur = async (envoi) => {
      chemins.push(envoi.chemin)
      return envoi.nature === 'demande' ? reponse(201, { id: 'd-42' }) : reponse(201, { id: 'p-1' })
    }

    expect(await traiterFile(expedier)).toEqual({ envoyes: 2, refuses: 0, restants: 0 })
    expect(chemins).toEqual(['/api/v1/demandes', '/api/v1/demandes/d-42/pieces-jointes'])
  })

  it('garde la photo prête à partir quand la demande arrive mais pas la photo', async () => {
    const { photo } = await demandeAvecPhoto()
    const expedier: Expediteur = async (envoi) => {
      if (envoi.nature === 'piece') throw new TypeError('Failed to fetch')
      return reponse(201, { id: 'd-42' })
    }

    await traiterFile(expedier)

    const enAttente = await baseEnvois.envois.get(photo.cle_envoi)
    expect(enAttente).toMatchObject({
      chemin: '/api/v1/demandes/d-42/pieces-jointes',
      demande_id: 'd-42',
      etat: 'en_attente',
    })
    expect(enAttente).not.toHaveProperty('parent')
  })

  it('refuse la photo quand la demande est refusée', async () => {
    const { photo } = await demandeAvecPhoto()

    await traiterFile(async () => reponse(403, { detail: 'Impayés', code: 'impayes_bloquants' }))

    expect(await baseEnvois.envois.get(photo.cle_envoi)).toMatchObject({
      etat: 'refuse',
      erreur: { code: 'demande_non_creee' },
    })
  })

  it('abandonner la demande retire aussi ses photos', async () => {
    const { demande } = await demandeAvecPhoto()

    await abandonnerEnvoi(demande.cle_envoi)

    expect(await lireFile()).toEqual([])
  })
})

describe('expedierParFetch', () => {
  it('envoie le JSON avec le jeton de connexion', async () => {
    await ouvrirSession('jeton-de-test')
    const envoi = await message({ contenu: 'Bonjour' })
    let recu: { autorisation: string | null; corps: unknown } | undefined
    serveur.use(
      http.post(url(CHEMIN), async ({ request }) => {
        recu = { autorisation: request.headers.get('Authorization'), corps: await request.json() }
        return HttpResponse.json({}, { status: 201 })
      }),
    )

    const resultat = await expedierParFetch(envoi)

    expect(resultat.status).toBe(201)
    expect(recu).toEqual({
      autorisation: 'Bearer jeton-de-test',
      corps: { contenu: 'Bonjour', cle_envoi: envoi.cle_envoi },
    })
  })

  it('utilise la méthode de l’envoi', async () => {
    const envoi = await mettreEnFile({
      methode: 'PUT',
      chemin: '/api/v1/demandes/d1/localisation',
      corps: { type: 'json', donnees: { adresse: 'Riviera' } },
      libelle: 'Lieu',
      nature: 'lieu',
    })
    serveur.use(http.put(url('/api/v1/demandes/d1/localisation'), () => HttpResponse.json({})))

    expect((await expedierParFetch(envoi)).status).toBe(200)
  })
})
