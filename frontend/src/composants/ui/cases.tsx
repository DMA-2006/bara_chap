import { Check } from '@phosphor-icons/react'
import { useId } from 'react'

import { cn } from '@/lib/utils'

import { classesLibelle } from './saisie'

/** Plusieurs choix parmi une liste (métiers, communes), en pastilles faciles à toucher. */
export function Cases<T extends string>({
  libelle,
  options,
  valeurs,
  surChangement,
  erreur,
  aide,
}: {
  libelle: string
  options: Readonly<Record<T, string>>
  valeurs: readonly T[]
  surChangement: (valeurs: T[]) => void
  erreur?: string | undefined
  aide?: string
}) {
  const id = useId()
  const basculer = (valeur: T) =>
    surChangement(valeurs.includes(valeur) ? valeurs.filter((v) => v !== valeur) : [...valeurs, valeur])

  return (
    <fieldset className="space-y-2" aria-describedby={erreur || aide ? `${id}-message` : undefined}>
      <legend className={classesLibelle}>{libelle}</legend>
      <div className="flex flex-wrap gap-2 pt-2">
        {(Object.entries(options) as [T, string][]).map(([valeur, texte]) => {
          const choisi = valeurs.includes(valeur)
          return (
            <label
              key={valeur}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-all duration-150 select-none active:scale-[0.98] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2',
                choisi
                  ? 'border-primary bg-primary-doux text-primary-fonce'
                  : 'border-border bg-card text-foreground hover:border-foreground/25 hover:bg-muted/60',
              )}
            >
              <input type="checkbox" className="sr-only" checked={choisi} onChange={() => basculer(valeur)} />
              {choisi && <Check className="size-3.5 animate-ressort" weight="bold" aria-hidden />}
              {texte}
            </label>
          )
        })}
      </div>
      {(erreur || aide) && (
        <p
          id={`${id}-message`}
          className={cn('text-[13px]', erreur ? 'font-medium text-destructive' : 'text-muted-foreground')}
        >
          {erreur ?? aide}
        </p>
      )}
    </fieldset>
  )
}
