/**
 * CarteHero — le widget « héros » du haut d'un tableau de bord (v5) : dégradé signature
 * `bg-marque`, un titre court, une valeur énorme, un sous-titre discret, un mini graphique et
 * des actions. Un seul par écran.
 *
 * Props :
 * - `titre: ReactNode` : ce que mesure la valeur (« Dépenses ce mois-ci ») ;
 * - `valeur: ReactNode` : le chiffre clé, déjà formaté (« 48 000 F ») ;
 * - `sousTitre?: ReactNode` : une phrase discrète sous la valeur ;
 * - `ton?: 'marque' | 'encre' | 'clair' | 'rouge'` : dégradé signature (par défaut), aplat encre
 *   chaud, ou carte blanche ; `'rouge'` est un alias de `'marque'`. Sur `marque` et `encre`, le
 *   contenu est blanc : passez `variante="sombre"` aux `GraphiqueBarres` et `RangeeActions` ;
 * - `enTete?: ReactNode` : à droite du titre (une pastille, un lien « Voir tout ») ;
 * - `actions?: ReactNode` : en bas de la carte, typiquement une `RangeeActions` (`variante="sombre"`) ;
 * - `children` : le mini graphique (`<GraphiqueBarres variante="sombre" />`, `clair` sur carte blanche) ;
 * - `className`.
 */
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function CarteHero({
  titre,
  valeur,
  sousTitre,
  ton = 'marque',
  enTete,
  actions,
  children,
  className,
}: {
  titre: ReactNode
  valeur: ReactNode
  sousTitre?: ReactNode
  ton?: 'marque' | 'encre' | 'clair' | 'rouge'
  enTete?: ReactNode
  actions?: ReactNode
  children?: ReactNode
  className?: string
}) {
  const sombre = ton !== 'clair'
  const marque = ton === 'marque' || ton === 'rouge'
  return (
    <section
      className={cn(
        'relative isolate overflow-hidden rounded-[26px] p-5 sm:p-7',
        marque && 'bg-marque text-white shadow-rouge',
        ton === 'encre' && 'bg-encre text-white',
        !sombre && 'bg-card text-foreground shadow-carte',
        className,
      )}
    >
      {/* Un motif discret : des cercles concentriques au trait fin, en haut à droite. */}
      <svg
        aria-hidden
        viewBox="0 0 200 200"
        className={cn(
          'pointer-events-none absolute -top-24 -right-24 -z-10 size-80',
          marque ? 'text-white/[0.16]' : sombre ? 'text-white/[0.06]' : 'text-foreground/[0.05]',
        )}
        fill="none"
        stroke="currentColor"
      >
        {[30, 55, 80, 100].map((r) => (
          <circle key={r} cx="100" cy="100" r={r} strokeWidth="0.6" />
        ))}
      </svg>
      <div className="flex items-start justify-between gap-3">
        <h2 className={cn('text-sm font-semibold', sombre ? 'text-white/90' : 'text-muted-foreground')}>{titre}</h2>
        {enTete}
      </div>
      <p className="mt-2 text-[44px] leading-none font-extrabold tracking-tight tabular-nums sm:text-[56px]">
        {valeur}
      </p>
      {sousTitre && (
        <p className={cn('mt-2.5 text-sm font-medium', sombre ? 'text-white/85' : 'text-muted-foreground')}>
          {sousTitre}
        </p>
      )}
      {children && <div className="mt-6">{children}</div>}
      {actions && (
        <div className={cn('mt-6 border-t pt-5', sombre ? 'border-white/20' : 'border-border')}>{actions}</div>
      )}
    </section>
  )
}
