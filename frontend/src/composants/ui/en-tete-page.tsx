/**
 * EnTetePage — gardé pour les écrans existants : c'est désormais un `GrandTitre` (v5), même API
 * qu'avant (`titre`, `sousTitre`, `retour`, `actions`, `etiquette`). Pour un nouvel écran,
 * préférez `GrandTitre` (il accepte aussi une `action` à droite du retour).
 */
import type { LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { GrandTitre } from './grand-titre'

export function EnTetePage({
  titre,
  sousTitre,
  retour,
  actions,
  etiquette,
}: {
  titre: ReactNode
  sousTitre?: ReactNode
  retour?: LinkProps & { libelle: string }
  actions?: ReactNode
  /** Au-dessus du titre : une pastille de statut, une référence. */
  etiquette?: ReactNode
}) {
  return <GrandTitre titre={titre} sousTitre={sousTitre} retour={retour} actions={actions} etiquette={etiquette} />
}
