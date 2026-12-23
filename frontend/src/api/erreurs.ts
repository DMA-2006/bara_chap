/**
 * Erreurs de l'API.
 *
 * Le back répond `{"detail": "message", "code": "identifiant_stable"}`. Le front se fie au
 * `code` (stable) et n'affiche `detail` que faute de message propre. Les erreurs de
 * validation de FastAPI (422) ont une autre forme : elles deviennent `donnees_invalides`,
 * avec le message de chaque champ.
 */

export class ErreurApi extends Error {
  readonly statut: number
  readonly code: string
  /** Message par champ (dernier élément de `loc`), pour les erreurs 422. */
  readonly champs: Readonly<Record<string, string>>

  constructor(statut: number, code: string, message: string, champs: Record<string, string> = {}) {
    super(message)
    this.name = 'ErreurApi'
    this.statut = statut
    this.code = code
    this.champs = champs
  }

  /** Vrai quand renvoyer la même requête plus tard a une chance d'aboutir. */
  get passagere(): boolean {
    return this.statut === 0 || this.statut === 408 || this.statut === 429 || this.statut >= 500
  }
}

/** Messages du front, prioritaires sur `detail`. Ajouter ici les codes à reformuler. */
const MESSAGES: Readonly<Record<string, string>> = {
  reseau_indisponible: 'Pas de connexion. Réessayez quand le réseau revient.',
  trop_de_requetes: 'Trop de requêtes. Patientez un instant puis réessayez.',
  serveur_sature: 'Le service est très sollicité. Réessayez dans quelques secondes.',
  non_authentifie: 'Votre session a expiré. Reconnectez-vous.',
  donnees_invalides: 'Certaines informations sont invalides.',
  erreur_inattendue: 'Une erreur est survenue. Réessayez.',
  // Inscription (POST /auth/creer-compte)
  inscription_expiree: 'La vérification de votre adresse a expiré. Demandez un nouveau code.',
  email_deja_utilise: 'Cette adresse e-mail a déjà un compte. Connectez-vous, ou utilisez « Mot de passe oublié ».',
  reference_invalide: 'La personne qui vous recommande doit être quelqu’un d’autre que vous.',
}

export function messageDuCode(code: string, repli?: string): string {
  return MESSAGES[code] ?? repli ?? MESSAGES.erreur_inattendue!
}

type DetailValidation = { loc?: unknown[]; msg?: unknown }

function champsInvalides(detail: unknown[]): Record<string, string> {
  const champs: Record<string, string> = {}
  for (const element of detail as DetailValidation[]) {
    const nom = element.loc?.at(-1)
    if (typeof nom === 'string' && typeof element.msg === 'string') {
      // Pydantic préfixe les messages des validateurs maison.
      champs[nom] ??= element.msg.replace(/^Value error, /, '')
    }
  }
  return champs
}

/** Transforme le corps d'une réponse en échec en `ErreurApi`. */
export function versErreurApi(statut: number, corps: unknown): ErreurApi {
  if (corps && typeof corps === 'object') {
    const { code, detail } = corps as { code?: unknown; detail?: unknown }
    if (typeof code === 'string') {
      return new ErreurApi(statut, code, messageDuCode(code, typeof detail === 'string' ? detail : undefined))
    }
    if (statut === 422 && Array.isArray(detail)) {
      const champs = champsInvalides(detail)
      const premier = Object.values(champs)[0]
      return new ErreurApi(statut, 'donnees_invalides', premier ?? messageDuCode('donnees_invalides'), champs)
    }
  }
  return new ErreurApi(statut, 'erreur_inattendue', messageDuCode('erreur_inattendue'))
}

export function erreurReseau(): ErreurApi {
  return new ErreurApi(0, 'reseau_indisponible', messageDuCode('reseau_indisponible'))
}

/** Message lisible pour n'importe quelle erreur attrapée. */
export function messageErreur(erreur: unknown): string {
  return erreur instanceof ErreurApi ? erreur.message : messageDuCode('erreur_inattendue')
}
