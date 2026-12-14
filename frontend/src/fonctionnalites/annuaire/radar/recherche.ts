/**
 * L'état du radar, gardé dans l'adresse : `?metier=plomberie&rayon=5&vue=carte`. Sans `rayon`,
 * le radar balaie ; avec, il montre les résultats (le retour depuis un profil ne rejoue rien).
 */
import { type Metier, METIERS } from '@/api/demandes'

import { type Rayon, RAYONS } from './placement'

export type RechercheRadar = {
  metier?: Metier | undefined
  rayon?: Rayon | undefined
  vue?: 'liste' | 'carte' | undefined
}

export function lireRechercheRadar(search: Record<string, unknown>): RechercheRadar {
  const recherche: RechercheRadar = {}
  if (typeof search.metier === 'string' && search.metier in METIERS) recherche.metier = search.metier as Metier
  // Le routeur relit `rayon=5` comme un nombre.
  const rayon = RAYONS.find((r) => r === String(search.rayon))
  if (rayon) recherche.rayon = rayon
  if (search.vue === 'carte' || search.vue === 'liste') recherche.vue = search.vue
  return recherche
}
