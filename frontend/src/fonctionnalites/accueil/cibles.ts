import { useQuery } from '@tanstack/react-query'
import type { LinkProps } from '@tanstack/react-router'

import { espaceDuRole, requeteMoi } from '@/api/moi'
import { jetonCourant } from '@/lib/session'

/**
 * Où mènent les boutons de l'accueil : l'espace du visiteur s'il est connecté, sinon
 * l'inscription. Un client connecté arrive directement sur le formulaire de demande.
 */
export function useCibles(): { espace?: LinkProps; besoin: LinkProps; services: LinkProps } {
  const connecte = jetonCourant() !== null
  const { data: moi } = useQuery({ ...requeteMoi, enabled: connecte })
  const role = connecte ? moi?.utilisateur.role : undefined
  const espace: LinkProps | undefined = role ? { to: espaceDuRole(role) } : undefined
  const besoin: LinkProps = role === 'client' ? { to: '/client/demandes/nouvelle' } : (espace ?? { to: '/inscription' })
  return { espace, besoin, services: espace ?? { to: '/inscription', search: { profil: 'prestataire' } } }
}
