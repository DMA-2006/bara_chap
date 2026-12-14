import { Eye, EyeOff } from 'lucide-react'
import { type ComponentProps, useId, useState } from 'react'

import { cn } from '@/lib/utils'

type Props = Omit<ComponentProps<'input'>, 'type'> & { libelle: string; erreur?: string | undefined; aide?: string }

/** Saisie de mot de passe, avec un bouton pour l'afficher (utile au téléphone). */
export function ChampMotDePasse({ libelle, erreur, aide, className, id, ...props }: Props) {
  const genere = useId()
  const identifiant = id ?? genere
  const idMessage = `${identifiant}-message`
  const [visible, setVisible] = useState(false)
  return (
    <div className="space-y-1.5">
      <label htmlFor={identifiant} className="text-sm font-medium">
        {libelle}
      </label>
      <div className="relative">
        <input
          id={identifiant}
          type={visible ? 'text' : 'password'}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={erreur || aide ? idMessage : undefined}
          className={cn(
            'h-11 w-full rounded-md border border-input bg-background pl-3 pr-11 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive',
            className,
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
      {(erreur || aide) && (
        <p id={idMessage} className={cn('text-sm', erreur ? 'text-destructive' : 'text-muted-foreground')}>
          {erreur ?? aide}
        </p>
      )}
    </div>
  )
}
