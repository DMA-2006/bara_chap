/**
 * Les étapes d'une liste en contrôle segmenté façon iPadOS : un rail gris clair, l'étape active
 * en pastille blanche surélevée, chaque étape avec son icône colorée. Défile au doigt au téléphone (sans barre), passe à la ligne sur grand écran.
 */
import { Link, type LinkProps } from '@tanstack/react-router'

import { TEINTES } from '@/composants/teintes'
import { cn } from '@/lib/utils'

import type { Visuel } from './etapes'

export type Segment = {
  cle: string
  libelle: string
  lien: LinkProps
  visuel: Visuel
  /** Le nombre d'éléments, affiché sur l'étape active seulement (les autres ne sont pas chargées). */
  compte?: number | undefined
}

export function Segments({ libelle, segments, actif }: { libelle: string; segments: Segment[]; actif: string }) {
  return (
    <nav aria-label={libelle} className="defile-x -mx-4 px-4 pb-1 sm:mx-0 sm:px-0">
      <ul className="inline-flex min-w-max gap-0.5 rounded-full bg-muted p-1 lg:min-w-0 lg:flex-wrap lg:rounded-3xl">
        {segments.map(({ cle, libelle: texte, lien, visuel, compte }) => {
          const choisi = cle === actif
          const Icone = visuel.icone
          return (
            <li key={cle}>
              <Link
                {...lien}
                aria-current={choisi ? 'page' : undefined}
                className={cn(
                  'inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  choisi
                    ? 'bg-card text-foreground shadow-[0_1px_3px_rgb(60_30_20/0.14),0_1px_1px_rgb(60_30_20/0.06)]'
                    : 'text-muted-foreground hover:bg-white/60 hover:text-foreground',
                )}
              >
                <Icone
                  className="size-[18px]"
                  weight={choisi ? 'fill' : 'bold'}
                  style={{ color: choisi ? TEINTES[visuel.teinte].texte : undefined }}
                  aria-hidden
                />
                {texte}
                {choisi && compte !== undefined && (
                  <span
                    className="rounded-full px-1.5 text-xs font-bold text-white tabular-nums"
                    style={{ background: TEINTES[visuel.teinte].texte }}
                  >
                    {compte}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
