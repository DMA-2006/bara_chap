import { type Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import type { Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'

/** Une information clé/valeur dans une `ListeCarte` : tuile d'icône colorée, libellé, valeur. */
export function LigneInfo({
  icone,
  teinte = 'gris',
  libelle,
  children,
}: {
  icone: Icon
  teinte?: Teinte
  libelle: string
  children: ReactNode
}) {
  return (
    <li className="flex items-center gap-3.5 px-4 py-3 sm:px-5">
      <TuileIcone icone={icone} teinte={teinte} />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{libelle}</p>
        <div className="text-sm font-semibold break-words">{children}</div>
      </div>
    </li>
  )
}
