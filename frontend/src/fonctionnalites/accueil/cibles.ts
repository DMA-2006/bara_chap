import { useQuery } from '@tanstack/react-query'
import type { LinkProps } from '@tanstack/react-router'

import type { Metier } from '@/api/demandes'
import { espaceDuRole, requeteMoi } from '@/api/moi'
import type { Commune } from '@/api/types'
import { capacitesDuCompte } from '@/composants/coque/navigation'
import { jetonCourant } from '@/lib/session'

/**
 * La page que le visiteur voulait voir avant de se connecter (`/client/prestataires?commune=cocody`).
 * L'accueil la note au toucher ; la connexion peut l'ouvrir ensuite au lieu de l'espace.
 */
export const CLE_APRES_CONNEXION = 'barachap:apres-connexion'

export type FiltresRecherche = { metier?: Metier | undefined; commune?: Commune | undefined }

/** Une destination de recherche : le lien, et ce qu'il faut retenir au toucher. */
export type LienRecherche = { lien: LinkProps; onClick?: () => void }

function adresseAnnuaire({ metier, commune }: FiltresRecherche): string {
  const parametres = new URLSearchParams()
  if (metier) parametres.set('metier', metier)
  if (commune) parametres.set('commune', commune)
  const suite = parametres.toString()
  return suite ? `/client/prestataires?${suite}` : '/client/prestataires'
}

function retenir(adresse: string) {
  try {
    sessionStorage.setItem(CLE_APRES_CONNEXION, adresse)
  } catch {
    // Navigation privée stricte : on ira simplement dans l'espace après la connexion.
  }
}

/**
 * Où mènent les boutons de l'accueil : l'espace du visiteur s'il est connecté, sinon
 * l'inscription. Un client connecté arrive directement sur le formulaire de demande.
 * `rechercher` mène à l'annuaire filtré (service, commune) : un client y va tout droit ; un
 * compte sans l'activité client l'active d'abord ; un visiteur se connecte d'abord.
 */
export function useCibles(): {
  espace?: LinkProps
  besoin: LinkProps
  services: LinkProps
  rechercher: (filtres: FiltresRecherche) => LienRecherche
  pres: LienRecherche
} {
  const connecte = jetonCourant() !== null
  const { data: moi } = useQuery({ ...requeteMoi, enabled: connecte })
  const role = connecte ? moi?.utilisateur.role : undefined
  // Connecté mais compte pas encore lu : on vise l'annuaire, la garde des espaces fera le reste.
  const client = connecte && (!moi || capacitesDuCompte(moi).client)
  const espace: LinkProps | undefined = role ? { to: espaceDuRole(role) } : undefined
  const besoin: LinkProps = role === 'client' ? { to: '/client/demandes/nouvelle' } : (espace ?? { to: '/inscription' })

  const rechercher = (filtres: FiltresRecherche): LienRecherche => {
    if (client) return { lien: { to: '/client/prestataires', search: filtres } }
    if (connecte) return { lien: { to: '/compte/devenir-client' } }
    return { lien: { to: '/connexion' }, onClick: () => retenir(adresseAnnuaire(filtres)) }
  }
  const pres: LienRecherche = client
    ? { lien: { to: '/client/prestataires/radar', search: {} } }
    : connecte
      ? { lien: { to: '/compte/devenir-client' } }
      : { lien: { to: '/connexion' }, onClick: () => retenir('/client/prestataires/radar') }

  return {
    espace,
    besoin,
    services: espace ?? { to: '/inscription', search: { profil: 'prestataire' } },
    rechercher,
    pres,
  }
}
