/**
 * Ce que l'on fait de la commune détectée par « Utiliser ma position » (sans React, testable).
 *
 * - le back a répondu : la commune s'applique si le point est en Côte d'Ivoire ;
 * - le back n'a pas pu répondre (erreur, route absente) : on garde le calcul local, même table ;
 * - sans réseau, la requête attend : on prend tout de suite le calcul local ;
 * - sinon on attend.
 */
import type { Commune } from '@/api/types'
import type { CommuneDetectee } from '@/lib/geo/useCommuneProche'

export type ResultatDetection =
  { statut: 'attente' } | { statut: 'trouvee'; commune: Commune; libelle: string } | { statut: 'hors_pays' }

export function resultatDetection(
  detectee: Pick<CommuneDetectee, 'commune' | 'libelle' | 'dansLePays' | 'chargement'>,
  enLigne: boolean,
): ResultatDetection {
  const { commune, libelle, dansLePays, chargement } = detectee
  if (!commune || !libelle) return { statut: 'attente' }
  if (dansLePays === false) return { statut: 'hors_pays' }
  if (chargement && enLigne) return { statut: 'attente' }
  return { statut: 'trouvee', commune, libelle }
}
