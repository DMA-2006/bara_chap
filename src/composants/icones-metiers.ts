/** Une icône et une couleur par métier, partagées par l'accueil et l'espace client. */
import { Droplets, type LucideIcon, Snowflake, Zap } from 'lucide-react'

import type { Metier } from '@/api/demandes'

export const ICONES_METIERS: readonly { metier: Metier; icone: LucideIcon; couleur: string }[] = [
  { metier: 'plomberie', icone: Droplets, couleur: 'text-sky-600' },
  { metier: 'climatisation', icone: Snowflake, couleur: 'text-cyan-600' },
  { metier: 'electricite', icone: Zap, couleur: 'text-amber-500' },
]
