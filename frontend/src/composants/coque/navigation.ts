/**
 * Les onglets de chaque espace : barre du bas au téléphone, menu latéral sur ordinateur.
 *
 * Un compte public peut être client, prestataire, ou les deux (comme Wave perso / business).
 * La navigation est donc pensée par **mode** : `capacitesDuCompte()` lit ce que le compte sait
 * faire (`est_client`, `est_prestataire` de GET /moi), `modesDuCompte()` en déduit les modes
 * ouverts, `modeDuChemin()` celui qui est affiché (d'après l'adresse) et
 * `ongletsDuRole(role, mode)` ses onglets. La bascule (`BasculeMode`) n'apparaît qu'avec deux
 * modes.
 */
import {
  ChatCenteredText,
  ClipboardText,
  GearSix,
  Hammer,
  House,
  type Icon,
  Lightning,
  Plus,
  Storefront,
  Tray,
  User,
  Users,
  UsersThree,
  Wallet,
} from '@phosphor-icons/react'

import type { MonCompte, Role } from '@/api/types'
import type { Teinte } from '@/composants/teintes'

type Chemin =
  | '/client'
  | '/client/demandes'
  | '/client/demandes/nouvelle'
  | '/client/prestataires'
  | '/reparateur'
  | '/reparateur/opportunites'
  | '/reparateur/missions'
  | '/reparateur/profil'
  | '/reparateur/messages'
  | '/reparateur/paiements'
  | '/equipe'
  | '/equipe/demandes'
  | '/equipe/reparateurs'
  | '/equipe/administration'
  | '/compte'

/** Les rubriques du menu latéral, dans cet ordre. */
export type Groupe = 'espace' | 'gestion' | 'compte'

export const LIBELLES_GROUPES: Readonly<Record<Groupe, string>> = {
  espace: 'Mon espace',
  gestion: 'Gestion',
  compte: 'Compte',
}

export type Onglet = {
  to: Chemin
  /** Libellé court, sous l'icône de la barre du bas (une dizaine de lettres au plus). */
  libelle: string
  /** Libellé du menu latéral et du bouton principal sur ordinateur, s'il diffère. */
  libelleLong?: string
  icone: Icon
  /** La couleur de sa tuile d'icône dans la barre latérale (façon iPadOS). */
  teinte: Teinte
  /** L'onglet est allumé pour ces adresses. */
  actif: (chemin: string) => boolean
  /** Le gros bouton rond au centre de la barre du bas. */
  principal?: boolean
  /** Rubrique du menu latéral (par défaut : `espace`). */
  groupe?: Groupe
  /** Seulement dans le menu latéral (la barre du bas garde 5 places au plus). */
  lateral?: boolean
}

/**
 * Les modes d'un compte. `client` et `prestataire` sont les deux faces d'un compte public ;
 * `equipe` est celui du personnel de BARA'CHAP.
 */
export type Mode = 'client' | 'prestataire' | 'equipe'

export const LIBELLES_MODES: Readonly<Record<Mode, string>> = {
  client: 'Mode client',
  prestataire: 'Mode prestataire',
  equipe: 'Équipe',
}

/** L'adresse d'accueil de chaque mode. */
export const ACCUEIL_DU_MODE: Readonly<Record<Mode, '/client' | '/reparateur' | '/equipe'>> = {
  client: '/client',
  prestataire: '/reparateur',
  equipe: '/equipe',
}

/** Ce que le compte sait faire : publier des besoins (client), proposer ses services (prestataire). */
export type Capacites = { client: boolean; prestataire: boolean }

/** Les capacités qu'un rôle implique seul (compte sans capacités connues). */
export function capacitesDuRole(role: Role): Capacites {
  return { client: role === 'client', prestataire: role === 'reparateur' }
}

type CompteLu = Pick<MonCompte, 'utilisateur' | 'est_client' | 'est_prestataire'>

/**
 * Les capacités du compte, d'après GET /moi. Le `role` ne dit plus ce qu'un compte public peut
 * faire ; on ne s'y replie que si l'API ne renvoie aucune capacité (personnel, ancienne réponse).
 */
export function capacitesDuCompte(moi: CompteLu): Capacites {
  const { role } = moi.utilisateur
  if (role === 'operateur' || role === 'admin') return { client: false, prestataire: false }
  if (moi.est_client || moi.est_prestataire) {
    return { client: Boolean(moi.est_client), prestataire: Boolean(moi.est_prestataire) }
  }
  return capacitesDuRole(role)
}

/** Les modes ouverts au compte, dans l'ordre de la bascule. */
export function modesDuCompte(role: Role, capacites: Capacites = capacitesDuRole(role)): Mode[] {
  if (role === 'operateur' || role === 'admin') return ['equipe']
  const modes: Mode[] = []
  if (capacites.client) modes.push('client')
  if (capacites.prestataire) modes.push('prestataire')
  return modes
}

/** Le mode affiché, d'après l'adresse ; à défaut, le premier mode du compte. */
export function modeDuChemin(chemin: string, modes: readonly Mode[]): Mode {
  const lu: Mode | undefined = chemin.startsWith('/reparateur')
    ? 'prestataire'
    : chemin.startsWith('/client')
      ? 'client'
      : chemin.startsWith('/equipe')
        ? 'equipe'
        : undefined
  if (lu && modes.includes(lu)) return lu
  return modes[0] ?? 'client'
}

const sous = (racine: string) => (chemin: string) => chemin === racine || chemin.startsWith(`${racine}/`)
const exact = (racine: string) => (chemin: string) => chemin.replace(/\/$/, '') === racine

const COMPTE: Onglet = {
  to: '/compte',
  libelle: 'Compte',
  libelleLong: 'Mon compte',
  icone: User,
  teinte: 'gris',
  actif: sous('/compte'),
  groupe: 'compte',
}

function ongletsClient(): Onglet[] {
  return [
    { to: '/client', libelle: 'Accueil', icone: House, teinte: 'orange', actif: exact('/client') },
    {
      to: '/client/demandes',
      libelle: 'Demandes',
      libelleLong: 'Mes demandes',
      icone: ClipboardText,
      teinte: 'bleu',
      actif: (c) => sous('/client/demandes')(c) && !c.startsWith('/client/demandes/nouvelle'),
    },
    {
      to: '/client/demandes/nouvelle',
      libelle: 'Exposer',
      libelleLong: 'Exposer un besoin',
      icone: Plus,
      teinte: 'marque',
      actif: sous('/client/demandes/nouvelle'),
      principal: true,
    },
    {
      to: '/client/prestataires',
      libelle: 'Pros',
      libelleLong: 'Trouver un pro',
      icone: UsersThree,
      teinte: 'vert',
      actif: sous('/client/prestataires'),
    },
    COMPTE,
  ]
}

function ongletsPrestataire(): Onglet[] {
  return [
    {
      to: '/reparateur',
      libelle: 'Accueil',
      icone: House,
      teinte: 'orange',
      actif: (c) => exact('/reparateur')(c) || c.startsWith('/reparateur/consultations'),
    },
    {
      to: '/reparateur/missions',
      libelle: 'Missions',
      libelleLong: 'Mes missions',
      icone: Hammer,
      teinte: 'bleu',
      actif: sous('/reparateur/missions'),
    },
    {
      to: '/reparateur/opportunites',
      libelle: 'Opportunités',
      libelleLong: 'Demandes près de moi',
      icone: Lightning,
      teinte: 'marque',
      actif: sous('/reparateur/opportunites'),
      principal: true,
    },
    {
      to: '/reparateur/profil',
      libelle: 'Profil',
      libelleLong: 'Mon profil public',
      icone: Storefront,
      teinte: 'violet',
      actif: sous('/reparateur/profil'),
    },
    {
      to: '/reparateur/messages',
      libelle: 'Messages',
      icone: ChatCenteredText,
      teinte: 'cyan',
      actif: sous('/reparateur/messages'),
      lateral: true,
    },
    {
      to: '/reparateur/paiements',
      libelle: 'Paiements',
      icone: Wallet,
      teinte: 'vert',
      actif: (c) => sous('/reparateur/paiements')(c) || c.startsWith('/reparateur/numero-paiement'),
      lateral: true,
    },
    {
      ...COMPTE,
      actif: (c) => sous('/compte')(c) || c.startsWith('/reparateur/inscription'),
    },
  ]
}

function ongletsEquipe(role: Role): Onglet[] {
  return [
    {
      to: '/equipe',
      libelle: 'Accueil',
      libelleLong: 'Tableau de bord',
      icone: House,
      teinte: 'orange',
      actif: exact('/equipe'),
    },
    {
      to: '/equipe/demandes',
      libelle: 'Demandes',
      icone: Tray,
      teinte: 'bleu',
      actif: sous('/equipe/demandes'),
    },
    {
      to: '/equipe/reparateurs',
      libelle: 'Réparateurs',
      icone: Users,
      teinte: 'indigo',
      actif: sous('/equipe/reparateurs'),
    },
    ...(role === 'admin'
      ? [
          {
            to: '/equipe/administration',
            libelle: 'Admin',
            libelleLong: 'Administration',
            icone: GearSix,
            teinte: 'gris',
            // Le réglage des e-mails est une rubrique de l'administration.
            actif: (c: string) => sous('/equipe/administration')(c) || sous('/equipe/courriel')(c),
            groupe: 'gestion',
          } satisfies Onglet,
        ]
      : []),
    COMPTE,
  ]
}

/**
 * Les onglets d'un compte. Sans `mode`, celui du rôle ; un compte qui a les deux capacités
 * passera le mode affiché (`modeDuChemin`).
 */
export function ongletsDuRole(role: Role, mode: Mode = modesDuCompte(role)[0] ?? 'client'): Onglet[] {
  if (role === 'operateur' || role === 'admin') return ongletsEquipe(role)
  return mode === 'prestataire' ? ongletsPrestataire() : ongletsClient()
}

/** Les onglets du menu latéral, rangés par rubrique (les rubriques vides sont omises). */
export function ongletsParGroupe(onglets: readonly Onglet[]): { groupe: Groupe; onglets: Onglet[] }[] {
  const ordre: Groupe[] = ['espace', 'gestion', 'compte']
  return ordre
    .map((groupe) => ({
      groupe,
      onglets: onglets.filter((o) => !o.principal && (o.groupe ?? 'espace') === groupe),
    }))
    .filter((g) => g.onglets.length > 0)
}

export const LIBELLES_ROLES: Readonly<Record<Role, string>> = {
  client: 'Client',
  reparateur: 'Prestataire',
  operateur: 'Opérations',
  admin: 'Administration',
}

const TYPES_COMPTE = { particulier: 'Particulier', entreprise: 'Entreprise' } as const

/**
 * Ce qu'est le compte, en quelques mots : « Particulier », « Entreprise · prestataire »,
 * « Particulier · client et prestataire »… Le personnel garde le libellé de son rôle.
 */
export function libelleDuCompte(moi: CompteLu & Pick<MonCompte, 'type_compte'>): string {
  const { role } = moi.utilisateur
  if (role === 'operateur' || role === 'admin') return LIBELLES_ROLES[role]
  const { client, prestataire } = capacitesDuCompte(moi)
  const type = moi.type_compte ? TYPES_COMPTE[moi.type_compte] : null
  if (client && prestataire) return `${type ?? 'Compte'} · client et prestataire`
  if (prestataire) return type ? `${type} · prestataire` : 'Prestataire'
  return type ?? 'Client'
}
