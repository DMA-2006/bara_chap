import { describe, expect, it } from 'vitest'

import { ErreurApi, messageErreur, versErreurApi } from './erreurs'

describe('versErreurApi', () => {
  it('garde le code stable du back et son message', () => {
    const erreur = versErreurApi(400, { detail: 'Code invalide ou expiré', code: 'code_invalide' })
    expect(erreur).toMatchObject({ statut: 400, code: 'code_invalide', message: 'Code invalide ou expiré' })
  })

  it('préfère le message du front quand il en a un', () => {
    const erreur = versErreurApi(429, { detail: 'Trop de requêtes, patienter un instant', code: 'trop_de_requetes' })
    expect(erreur.message).toBe('Trop de requêtes. Patientez un instant puis réessayez.')
  })

  it('lit les erreurs de validation de FastAPI champ par champ', () => {
    const erreur = versErreurApi(422, {
      detail: [
        {
          loc: ['body', 'telephone'],
          msg: 'Value error, Numéro de mobile ivoirien attendu, par exemple 07 00 00 00 00',
          type: 'value_error',
        },
      ],
    })
    expect(erreur.code).toBe('donnees_invalides')
    expect(erreur.champs).toEqual({ telephone: 'Numéro de mobile ivoirien attendu, par exemple 07 00 00 00 00' })
    expect(erreur.message).toBe('Numéro de mobile ivoirien attendu, par exemple 07 00 00 00 00')
  })

  it("n'expose rien d'une réponse inattendue", () => {
    const erreur = versErreurApi(500, '<html>Internal Server Error</html>')
    expect(erreur.code).toBe('erreur_inattendue')
    expect(erreur.message).toBe('Une erreur est survenue. Réessayez.')
  })

  it.each([
    [0, true],
    [408, true],
    [429, true],
    [503, true],
    [400, false],
    [403, false],
    [409, false],
  ])('statut %i passager : %s', (statut, attendu) => {
    expect(new ErreurApi(statut, 'x', 'x').passagere).toBe(attendu)
  })
})

describe('messageErreur', () => {
  it('donne un message générique pour une erreur qui ne vient pas de l’API', () => {
    expect(messageErreur(new TypeError('boum'))).toBe('Une erreur est survenue. Réessayez.')
  })
})
