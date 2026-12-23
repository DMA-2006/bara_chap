import { describe, expect, it } from 'vitest'

import { ErreurApi } from '@/api/erreurs'

import {
  codeTropSimple,
  corpsCreation,
  etapeACorriger,
  etapesDuParcours,
  refusCodeSecret,
  type Saisie,
  saisieInitiale,
  schemaIdentite,
  schemaLieu,
  schemaObjectifs,
  schemaPaiement,
  schemaProfil,
  schemaServices,
} from './parcours-inscription'

const AWA: Saisie = {
  ...saisieInitiale(),
  type_compte: 'particulier',
  client: true,
  nom: ' Awa Koné ',
  telephone: '07 00 00 00 00',
  email: 'awa@exemple.ci',
  mot_de_passe: 'Lagune2026',
  confirmation: 'Lagune2026',
  commune: 'cocody',
  adresse: ' Riviera 2, près de la pharmacie ',
  nom_entreprise: 'Ignoré pour un particulier',
  code_secret: '2580',
}

function messages(resultat: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return Object.fromEntries((resultat.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]))
}

describe('etapesDuParcours', () => {
  it('saute services et paiement pour qui cherche seulement des prestataires', () => {
    expect(etapesDuParcours({ prestataire: false })).toEqual([
      'profil',
      'objectifs',
      'identite',
      'lieu',
      'code_secret',
      'verification',
    ])
  })

  it('ajoute services et paiement pour qui propose ses services', () => {
    expect(etapesDuParcours({ prestataire: true })).toEqual([
      'profil',
      'objectifs',
      'identite',
      'lieu',
      'services',
      'paiement',
      'code_secret',
      'verification',
    ])
  })

  it('pré-coche « Proposer mes services » sur demande', () => {
    expect(saisieInitiale({ prestataire: true })).toMatchObject({ prestataire: true, client: false })
  })
})

describe('règles des étapes', () => {
  it('exige un type de compte', () => {
    expect(messages(schemaProfil.safeParse({ type_compte: undefined }))).toEqual({
      type_compte: 'Choisissez Particulier ou Entreprise',
    })
  })

  it('exige au moins une capacité', () => {
    expect(messages(schemaObjectifs.safeParse({ client: false, prestataire: false }))).toEqual({
      client: 'Choisissez au moins une option',
    })
    expect(schemaObjectifs.safeParse({ client: false, prestataire: true }).success).toBe(true)
  })

  it('vérifie téléphone, e-mail, force et confirmation du mot de passe', () => {
    const resultat = schemaIdentite.safeParse({
      nom: '',
      telephone: '09 00 00 00 00',
      email: 'awa',
      mot_de_passe: 'motdepasse',
      confirmation: 'autre',
    })
    expect(Object.keys(messages(resultat)).sort()).toEqual([
      'confirmation',
      'email',
      'mot_de_passe',
      'nom',
      'telephone',
    ])
    expect(
      messages(schemaIdentite.safeParse({ ...AWA, mot_de_passe: 'Lagune2026', confirmation: 'Lagune2027' })),
    ).toEqual({ confirmation: 'Les deux mots de passe ne sont pas identiques' })
  })

  it('demande le quartier à un client et le nom à une entreprise cliente', () => {
    const vide = { commune: 'cocody', adresse: '', nom_entreprise: '' }
    expect(schemaLieu({ client: false, type_compte: 'entreprise' }).safeParse(vide).success).toBe(true)
    expect(Object.keys(messages(schemaLieu({ client: true, type_compte: 'particulier' }).safeParse(vide)))).toEqual([
      'adresse',
    ])
    expect(
      Object.keys(messages(schemaLieu({ client: true, type_compte: 'entreprise' }).safeParse(vide))).sort(),
    ).toEqual(['adresse', 'nom_entreprise'])
    expect(messages(schemaLieu({ client: false, type_compte: null }).safeParse({ ...vide, commune: '' }))).toEqual({
      commune: 'Choisissez une commune',
    })
  })

  it('exige au moins un service et une commune', () => {
    expect(Object.keys(messages(schemaServices.safeParse({ metiers: [], communes: [] }))).sort()).toEqual([
      'communes',
      'metiers',
    ])
  })

  it('accepte un paiement et une référence vides, refuse une référence à moitié ou soi-même', () => {
    const schema = schemaPaiement({ telephone: '07 00 00 00 00' })
    expect(
      schema.safeParse({ moyen_paiement: null, numero_paiement: '', reference_nom: '', reference_telephone: '' })
        .success,
    ).toBe(true)
    expect(
      messages(
        schema.safeParse({
          moyen_paiement: null,
          numero_paiement: '12',
          reference_nom: 'Konan',
          reference_telephone: '',
        }),
      ),
    ).toEqual({
      numero_paiement: 'Numéro Mobile Money ivoirien attendu',
      reference_telephone: 'Indiquez aussi son téléphone',
    })
    expect(
      messages(
        schema.safeParse({
          moyen_paiement: null,
          numero_paiement: '',
          reference_nom: 'Konan',
          reference_telephone: '+2250700000000',
        }),
      ),
    ).toEqual({ reference_telephone: 'La référence doit être une autre personne que vous' })
  })
})

describe('code secret', () => {
  it.each(['0000', '1234', '4321', '6789'])('refuse %s, trop simple', (code) => {
    expect(codeTropSimple(code)).toBe(true)
  })

  it.each(['2580', '1357', '1212', '0852'])('accepte %s', (code) => {
    expect(refusCodeSecret(code)).toBeNull()
  })

  it('exige 4 chiffres', () => {
    expect(refusCodeSecret('12a4')).toBe('Le code secret a 4 chiffres')
    expect(refusCodeSecret('1234')).toBe('Ce code est trop facile à deviner : choisissez-en un autre')
  })
})

describe('corpsCreation', () => {
  it('envoie un particulier client sans nom d’entreprise ni champ prestataire', () => {
    expect(corpsCreation(AWA, 'jeton')).toEqual({
      jeton_inscription: 'jeton',
      type_compte: 'particulier',
      nom: 'Awa Koné',
      telephone: '+2250700000000',
      mot_de_passe: 'Lagune2026',
      code_secret: '2580',
      client: true,
      prestataire: false,
      commune: 'cocody',
      adresse: 'Riviera 2, près de la pharmacie',
    })
  })

  it('envoie une entreprise qui fait les deux, payée par défaut sur son téléphone', () => {
    const corps = corpsCreation(
      {
        ...AWA,
        type_compte: 'entreprise',
        prestataire: true,
        nom_entreprise: ' Froid Express ',
        metiers: ['climatisation'],
        communes: ['cocody', 'bouake'],
        reference_nom: 'Konan Didier',
        reference_telephone: '05 99 88 77 66',
      },
      'jeton',
    )
    expect(corps).toMatchObject({
      type_compte: 'entreprise',
      client: true,
      prestataire: true,
      nom_entreprise: 'Froid Express',
      metiers: ['climatisation'],
      communes: ['cocody', 'bouake'],
      reference_nom: 'Konan Didier',
      reference_telephone: '+2250599887766',
    })
    expect(corps).not.toHaveProperty('numero_paiement')
  })

  it('n’envoie pas d’adresse à un prestataire seul', () => {
    const corps = corpsCreation(
      {
        ...AWA,
        client: false,
        prestataire: true,
        metiers: ['plomberie'],
        communes: ['cocody'],
        numero_paiement: '0101010101',
      },
      'jeton',
    )
    expect(corps).not.toHaveProperty('adresse')
    expect(corps).not.toHaveProperty('reference_nom')
    expect(corps.numero_paiement).toBe('+2250101010101')
  })
})

describe('etapeACorriger', () => {
  it('ramène à l’étape du champ refusé par le back', () => {
    expect(etapeACorriger(new ErreurApi(409, 'email_deja_utilise', 'Adresse déjà utilisée'))).toBe('identite')
    expect(etapeACorriger(new ErreurApi(409, 'reference_invalide', 'Référence'))).toBe('paiement')
    expect(etapeACorriger(new ErreurApi(422, 'donnees_invalides', 'Invalide', { telephone: 'Numéro' }))).toBe(
      'identite',
    )
    expect(etapeACorriger(new ErreurApi(401, 'inscription_expiree', 'Expirée'))).toBeNull()
    expect(etapeACorriger(new Error('autre'))).toBeNull()
  })
})
