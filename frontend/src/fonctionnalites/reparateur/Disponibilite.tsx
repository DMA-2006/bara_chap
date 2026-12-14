/** L'interrupteur « Disponible » : les clients voient d'abord les prestataires disponibles. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Lightning, Moon } from '@phosphor-icons/react'

import { messageErreur } from '@/api/erreurs'
import { modifierProfil, requeteMonProfil } from '@/api/profil-prestataire'
import { TuileIcone } from '@/composants/TuileIcone'
import { cn } from '@/lib/utils'

export function Interrupteur({
  actif,
  surChangement,
  libelle,
  desactive,
  className,
}: {
  actif: boolean
  surChangement: (actif: boolean) => void
  libelle: string
  desactive?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      aria-label={libelle}
      disabled={desactive}
      onClick={() => surChangement(!actif)}
      className={cn(
        'relative inline-flex h-[31px] w-[51px] shrink-0 before:absolute before:-inset-2 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60',
        actif ? 'bg-[#2CA94B]' : 'bg-[#E3DEDB]',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'inline-block size-[27px] rounded-full bg-white shadow-[0_3px_8px_rgb(0_0_0/0.15),0_1px_1px_rgb(0_0_0/0.16)] transition-transform duration-200 motion-reduce:transition-none',
          actif ? 'translate-x-[22px]' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}

/** Ligne « Disponible / Indisponible » enregistrée tout de suite (mise à jour optimiste). */
export function Disponibilite({ className }: { className?: string }) {
  const clientRequetes = useQueryClient()
  const { data: profil } = useQuery(requeteMonProfil)
  const changement = useMutation({
    mutationFn: (disponible: boolean) => modifierProfil({ disponible }),
    onMutate: async (disponible) => {
      await clientRequetes.cancelQueries({ queryKey: requeteMonProfil.queryKey })
      const avant = clientRequetes.getQueryData(requeteMonProfil.queryKey)
      if (avant) clientRequetes.setQueryData(requeteMonProfil.queryKey, { ...avant, disponible })
      return { avant }
    },
    onError: (_e, _v, contexte) => {
      if (contexte?.avant) clientRequetes.setQueryData(requeteMonProfil.queryKey, contexte.avant)
    },
    onSuccess: (profilAJour) => clientRequetes.setQueryData(requeteMonProfil.queryKey, profilAJour),
  })
  if (!profil) return null
  const disponible = profil.disponible
  return (
    <div className={cn('flex items-center gap-3.5 rounded-2xl bg-card px-4 py-3 shadow-carte', className)}>
      <TuileIcone icone={disponible ? Lightning : Moon} teinte={disponible ? 'vert' : 'gris'} taille="md" />
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-bold">{disponible ? 'Disponible' : 'Indisponible'}</p>
        <p className={cn('text-[13px]', changement.isError ? 'text-destructive' : 'text-muted-foreground')}>
          {changement.isError
            ? messageErreur(changement.error)
            : disponible
              ? 'Les clients vous voient en premier'
              : 'Vous passez après les disponibles'}
        </p>
      </div>
      <Interrupteur
        actif={disponible}
        libelle="Disponible pour de nouvelles missions"
        surChangement={(valeur) => changement.mutate(valeur)}
        desactive={changement.isPending}
      />
    </div>
  )
}
