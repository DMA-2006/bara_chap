import { CaretDown } from '@phosphor-icons/react'
import { type ComponentProps, useId } from 'react'

import { cn } from '@/lib/utils'

import { classesLibelle, classesSaisie } from './saisie'

type ChampProps = ComponentProps<'input'> & { libelle: string; erreur?: string | undefined; aide?: string }

function Message({ id, erreur, aide }: { id: string; erreur?: string | undefined; aide?: string | undefined }) {
  if (!erreur && !aide) return null
  return (
    <p id={id} className={cn('text-[13px]', erreur ? 'font-medium text-destructive' : 'text-muted-foreground')}>
      {erreur ?? aide}
    </p>
  )
}

/** Libellé, saisie et message d'erreur reliés pour les lecteurs d'écran. */
export function Champ({ libelle, erreur, aide, className, id, ...props }: ChampProps) {
  const genere = useId()
  const identifiant = id ?? genere
  const idMessage = `${identifiant}-message`
  return (
    <div className="space-y-2">
      <label htmlFor={identifiant} className={classesLibelle}>
        {libelle}
      </label>
      <input
        id={identifiant}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur || aide ? idMessage : undefined}
        className={cn(classesSaisie, 'h-12', className)}
        {...props}
      />
      <Message id={idMessage} erreur={erreur} aide={aide} />
    </div>
  )
}

type ChoixProps = ComponentProps<'select'> & {
  libelle: string
  erreur?: string | undefined
  aide?: string
  options: Readonly<Record<string, string>>
}

export function Choix({ libelle, erreur, aide, options, className, id, ...props }: ChoixProps) {
  const genere = useId()
  const identifiant = id ?? genere
  const idMessage = `${identifiant}-message`
  return (
    <div className="space-y-2">
      <label htmlFor={identifiant} className={classesLibelle}>
        {libelle}
      </label>
      <div className="relative">
        <select
          id={identifiant}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={erreur || aide ? idMessage : undefined}
          className={cn(classesSaisie, 'h-12 appearance-none pr-11', className)}
          {...props}
        >
          <option value="">Choisir…</option>
          {Object.entries(options).map(([valeur, texte]) => (
            <option key={valeur} value={valeur}>
              {texte}
            </option>
          ))}
        </select>
        <CaretDown
          className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      </div>
      <Message id={idMessage} erreur={erreur} aide={aide} />
    </div>
  )
}
