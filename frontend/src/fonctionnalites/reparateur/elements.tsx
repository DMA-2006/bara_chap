/** Petits éléments partagés par les écrans du prestataire : pastille d'état, bouton Appeler. */
import { Phone } from '@phosphor-icons/react'

import { ETATS_MISSION, type EtatMission } from '@/api/reparateur'
import { Pastille, type TonPastille } from '@/composants/ui/pastille'
import { cn } from '@/lib/utils'

const TONS_ETAT: Readonly<Record<EtatMission, TonPastille>> = {
  affectee: 'attention',
  en_cours: 'info',
  preuves_envoyees: 'info',
  validee: 'succes',
  en_litige: 'erreur',
  annulee: 'neutre',
}

/** L'état d'une mission, en pastille douce colorée. */
export function PastilleEtat({ etat, className }: { etat: EtatMission; className?: string }) {
  return (
    <Pastille ton={TONS_ETAT[etat]} className={className}>
      {ETATS_MISSION[etat]}
    </Pastille>
  )
}

/**
 * Le gros bouton rond « Appeler », facile à toucher dehors. Contacter n'est pas se localiser :
 * le lien `tel:` reste permis ; aucun lien vers une application de cartes.
 */
export function BoutonAppeler({ telephone, className }: { telephone: string | null | undefined; className?: string }) {
  if (!telephone) return null
  return (
    <a
      href={`tel:${telephone}`}
      className={cn(
        'group flex flex-col items-center gap-1.5 rounded-2xl text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-succes text-white shadow-carte transition-transform group-hover:scale-105 group-active:scale-95">
        <Phone className="size-6" weight="fill" aria-hidden />
      </span>
      Appeler
    </a>
  )
}
