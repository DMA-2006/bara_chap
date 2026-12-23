/** L'icône et la couleur de chaque étape de la file et de chaque statut du réseau (v5). */
import {
  ArrowCounterClockwise,
  CheckCircle,
  ClipboardText,
  HandArrowDown,
  HourglassMedium,
  type Icon,
  PaperPlaneTilt,
  Prohibit,
  SealCheck,
  SquaresFour,
  Toolbox,
  Tray,
  XCircle,
} from '@phosphor-icons/react'

import type { StatutReparateur } from '@/api/reseau-reparateurs'
import type { Teinte } from '@/composants/teintes'

export type Visuel = { icone: Icon; teinte: Teinte }

/** Par clé de `FILES_DE_TRAVAIL`. */
export const VISUELS_ETAPES: Readonly<Record<string, Visuel>> = {
  nouvelles: { icone: Tray, teinte: 'orange' },
  etude: { icone: ClipboardText, teinte: 'bleu' },
  devis: { icone: PaperPlaneTilt, teinte: 'violet' },
  refus: { icone: ArrowCounterClockwise, teinte: 'rose' },
  affecter: { icone: HandArrowDown, teinte: 'vert' },
  terrain: { icone: Toolbox, teinte: 'menthe' },
  toutes: { icone: SquaresFour, teinte: 'gris' },
}

export const VISUELS_RESEAU: Readonly<Record<StatutReparateur, Visuel>> = {
  a_examiner: { icone: SealCheck, teinte: 'indigo' },
  valide: { icone: CheckCircle, teinte: 'vert' },
  en_attente: { icone: HourglassMedium, teinte: 'jaune' },
  refuse: { icone: XCircle, teinte: 'rouge' },
  suspendu: { icone: Prohibit, teinte: 'gris' },
}
