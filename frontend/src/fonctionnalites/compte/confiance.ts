/**
 * Les badges de confiance du compte et ce qu'il reste à faire pour chacun.
 *
 * Pour un prestataire, le back les calcule (GET /moi/prestataire → `badges`) : on s'y fie.
 * Pour un client seul, on les déduit de GET /moi (e-mail vérifié à l'inscription, photo,
 * téléphone) ; référence et validation ne concernent que les prestataires.
 */
import type { MonCompte } from '@/api/types'

export type Badge = 'email_confirme' | 'photo' | 'telephone' | 'reference' | 'valide'

export type EtatBadge = {
  badge: Badge
  libelle: string
  obtenu: boolean
  /** Ce que le badge atteste (obtenu) ou ce qu'il reste à faire (manquant). */
  detail: string
  /** Où aller pour l'obtenir, s'il manque et qu'une action est possible. */
  action?: { libelle: string; vers: '/compte/profil' | '/reparateur/inscription' | 'photo' }
}

const LIBELLES: Readonly<Record<Badge, string>> = {
  email_confirme: 'E-mail confirmé',
  photo: 'Photo de profil',
  telephone: 'Téléphone renseigné',
  reference: 'Référence fournie',
  valide: 'Validé par BARA’CHAP',
}

type Compte = Pick<MonCompte, 'utilisateur' | 'a_photo' | 'est_prestataire' | 'reparateur'>

function detailValide(
  statut: NonNullable<MonCompte['reparateur']>['statut'] | undefined,
): Pick<EtatBadge, 'detail' | 'action'> {
  switch (statut) {
    case 'a_examiner':
      return { detail: 'Votre dossier est en cours d’examen par l’équipe.' }
    case 'refuse':
      return {
        detail: 'Votre dossier a été refusé : corrigez-le puis renvoyez-le.',
        action: { libelle: 'Voir mon dossier', vers: '/reparateur/inscription' },
      }
    case 'suspendu':
      return { detail: 'Votre compte prestataire est suspendu : contactez BARA’CHAP.' }
    default:
      return {
        detail: 'Complétez votre dossier (photo, pièce d’identité, preuves) et envoyez-le.',
        action: { libelle: 'Compléter mon dossier', vers: '/reparateur/inscription' },
      }
  }
}

/**
 * `badgesPrestataire` : les badges renvoyés par GET /moi/prestataire (undefined pour un client
 * seul ou tant qu'ils ne sont pas chargés).
 */
export function etatsConfiance(moi: Compte, badgesPrestataire?: readonly string[]): EtatBadge[] {
  const prestataire = Boolean(moi.est_prestataire)
  const calcule = prestataire && badgesPrestataire !== undefined
  const a = (badge: Badge, deduit: boolean) => (calcule ? badgesPrestataire.includes(badge) : deduit)

  const etats: EtatBadge[] = [
    {
      badge: 'email_confirme',
      libelle: LIBELLES.email_confirme,
      obtenu: a('email_confirme', true),
      detail: a('email_confirme', true)
        ? 'Votre adresse a été vérifiée par un code.'
        : 'Votre adresse n’a pas été vérifiée par un code à l’inscription.',
    },
    a('photo', moi.a_photo)
      ? { badge: 'photo', libelle: LIBELLES.photo, obtenu: true, detail: 'On vous reconnaît du premier coup d’œil.' }
      : {
          badge: 'photo',
          libelle: LIBELLES.photo,
          obtenu: false,
          detail: 'Ajoutez une photo de vous, bien visible.',
          action: { libelle: 'Ajouter ma photo', vers: 'photo' },
        },
    a('telephone', Boolean(moi.utilisateur.telephone))
      ? { badge: 'telephone', libelle: LIBELLES.telephone, obtenu: true, detail: 'On peut vous joindre facilement.' }
      : {
          badge: 'telephone',
          libelle: LIBELLES.telephone,
          obtenu: false,
          detail: 'Renseignez votre numéro de mobile.',
          action: { libelle: 'Ajouter mon numéro', vers: '/compte/profil' },
        },
  ]
  if (!prestataire) return etats

  etats.push(
    a('reference', false)
      ? { badge: 'reference', libelle: LIBELLES.reference, obtenu: true, detail: 'Une personne vous recommande.' }
      : {
          badge: 'reference',
          libelle: LIBELLES.reference,
          obtenu: false,
          detail: 'Indiquez dans votre dossier une personne qui vous recommande (nom et numéro).',
          action: { libelle: 'Ajouter une référence', vers: '/reparateur/inscription' },
        },
    a('valide', moi.reparateur?.statut === 'valide')
      ? {
          badge: 'valide',
          libelle: LIBELLES.valide,
          obtenu: true,
          detail: 'Votre dossier a été vérifié : vous figurez dans l’annuaire.',
        }
      : { badge: 'valide', libelle: LIBELLES.valide, obtenu: false, ...detailValide(moi.reparateur?.statut) },
  )
  return etats
}

/** Un mot pour la jauge de confiance : « à construire », « bonne », « excellente ». */
export function niveauConfiance(obtenus: number, total: number): string {
  if (total === 0 || obtenus === 0) return 'à construire'
  if (obtenus >= total) return 'excellente'
  return obtenus / total >= 0.5 ? 'bonne' : 'en route'
}
