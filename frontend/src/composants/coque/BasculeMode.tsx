/**
 * La bascule « Mode client / Mode prestataire » d'un compte qui a les deux capacités (comme
 * Wave perso / business) : un sélecteur segmenté façon iOS (v5 : choisi en carte blanche,
 * icône rouge). Elle ne s'affiche que si le compte a
 * au moins deux modes (`est_client` et `est_prestataire` de GET /moi).
 *
 * Props : `modes` (les modes ouverts, `modesDuCompte()`), `actuel` (le mode affiché),
 * `compacte` (barre du haut au téléphone : libellés courts).
 */
import { Briefcase, User } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'

import { cn } from '@/lib/utils'

import { ACCUEIL_DU_MODE, LIBELLES_MODES, type Mode } from './navigation'

const COURTS: Readonly<Record<Mode, string>> = { client: 'Client', prestataire: 'Prestataire', equipe: 'Équipe' }

export function BasculeMode({
  modes,
  actuel,
  compacte = false,
  className,
}: {
  modes: readonly Mode[]
  actuel: Mode
  compacte?: boolean
  className?: string
}) {
  if (modes.length < 2) return null
  return (
    <nav aria-label="Changer de mode" className={cn('rounded-full bg-foreground/[0.06] p-0.5', className)}>
      <ul className="flex">
        {modes.map((mode) => {
          const choisi = mode === actuel
          const Icone = mode === 'prestataire' ? Briefcase : User
          return (
            <li key={mode} className="flex-1">
              <Link
                to={ACCUEIL_DU_MODE[mode]}
                aria-current={choisi ? 'page' : undefined}
                className={cn(
                  'flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold whitespace-nowrap transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  choisi ? 'bg-card text-foreground shadow-carte' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icone
                  className={cn('size-4', choisi && 'text-primary')}
                  weight={choisi ? 'fill' : 'regular'}
                  aria-hidden
                />
                {compacte ? COURTS[mode] : LIBELLES_MODES[mode]}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
