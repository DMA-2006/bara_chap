import { type ComponentProps, useId } from 'react'

import { cn } from '@/lib/utils'

const classesSaisie =
  'h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive'

type ChampProps = ComponentProps<'input'> & { libelle: string; erreur?: string | undefined; aide?: string }

/** Libellé, saisie et message d'erreur reliés pour les lecteurs d'écran. */
export function Champ({ libelle, erreur, aide, className, id, ...props }: ChampProps) {
  const genere = useId()
  const identifiant = id ?? genere
  const idMessage = `${identifiant}-message`
  return (
    <div className="space-y-1.5">
      <label htmlFor={identifiant} className="text-sm font-medium">
        {libelle}
      </label>
      <input
        id={identifiant}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur || aide ? idMessage : undefined}
        className={cn(classesSaisie, className)}
        {...props}
      />
      {(erreur || aide) && (
        <p id={idMessage} className={cn('text-sm', erreur ? 'text-destructive' : 'text-muted-foreground')}>
          {erreur ?? aide}
        </p>
      )}
    </div>
  )
}

type ChoixProps = ComponentProps<'select'> & {
  libelle: string
  erreur?: string | undefined
  options: Readonly<Record<string, string>>
}

export function Choix({ libelle, erreur, options, className, id, ...props }: ChoixProps) {
  const genere = useId()
  const identifiant = id ?? genere
  return (
    <div className="space-y-1.5">
      <label htmlFor={identifiant} className="text-sm font-medium">
        {libelle}
      </label>
      <select
        id={identifiant}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur ? `${identifiant}-message` : undefined}
        className={cn(classesSaisie, className)}
        {...props}
      >
        <option value="">Choisir…</option>
        {Object.entries(options).map(([valeur, texte]) => (
          <option key={valeur} value={valeur}>
            {texte}
          </option>
        ))}
      </select>
      {erreur && (
        <p id={`${identifiant}-message`} className="text-sm text-destructive">
          {erreur}
        </p>
      )}
    </div>
  )
}
