/**
 * « Utiliser ma position » : lit le GPS du téléphone (usePosition), trouve la commune la plus
 * proche (useCommuneProche → GET /geo/commune, calcul local en repli) et la propose au
 * formulaire. Tout se passe dans l'application. Sans GPS ou hors du pays, on garde le choix
 * manuel dans la liste, avec une phrase courte.
 *
 * Props : `surCommune(commune)` : appelée une fois par commune trouvée ; `className`.
 */
import { CircleNotch, MapPin, NavigationArrow } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'

import type { Commune } from '@/api/types'
import { useCommuneProche } from '@/lib/geo/useCommuneProche'
import { usePosition } from '@/lib/geo/usePosition'
import { useEnLigne } from '@/lib/reseau'
import { cn } from '@/lib/utils'

import { resultatDetection } from './detection-commune'

export function BoutonMaPosition({
  surCommune,
  className,
}: {
  surCommune: (commune: Commune) => void
  className?: string
}) {
  const { etat, point, demander } = usePosition()
  const enLigne = useEnLigne()
  // On ne réagit qu'à une lecture demandée ici, pas à une position gardée d'un autre écran.
  const [demandee, setDemandee] = useState(false)
  const detectee = useCommuneProche(demandee ? point?.latitude : null, demandee ? point?.longitude : null)
  const resultat = resultatDetection(detectee, enLigne)
  const appliquee = useRef<Commune | null>(null)

  const trouvee = resultat.statut === 'trouvee' ? resultat.commune : null
  useEffect(() => {
    if (!trouvee || appliquee.current === trouvee) return
    appliquee.current = trouvee
    surCommune(trouvee)
  }, [trouvee, surCommune])

  const cherche = demandee && (etat.statut === 'demande' || (point !== null && resultat.statut === 'attente'))
  const echec = demandee && (etat.statut === 'refusee' || etat.statut === 'indisponible')

  return (
    <div className={cn('space-y-2', className)}>
      <button
        type="button"
        onClick={() => {
          appliquee.current = null
          setDemandee(true)
          void demander()
        }}
        disabled={cherche}
        className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-info/10 text-[16px] font-bold text-info-fonce ring-1 ring-info/25 transition-all duration-150 ring-inset hover:bg-info/15 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70"
      >
        {cherche ? (
          <CircleNotch className="size-5 animate-spin" weight="bold" aria-hidden />
        ) : (
          <NavigationArrow className="size-5" weight="fill" aria-hidden />
        )}
        {cherche ? 'Je vous cherche…' : 'Utiliser ma position'}
      </button>
      <p aria-live="polite" className="min-h-5 text-center text-[13px] font-medium">
        {resultat.statut === 'trouvee' && demandee && (
          <span className="inline-flex items-center gap-1.5 text-succes-fonce">
            <MapPin className="size-4" weight="fill" aria-hidden />
            Vous êtes à {resultat.libelle}
          </span>
        )}
        {resultat.statut === 'hors_pays' && demandee && (
          <span className="text-muted-foreground">Hors de Côte d’Ivoire : choisissez dans la liste.</span>
        )}
        {echec && <span className="text-muted-foreground">Position indisponible : choisissez dans la liste.</span>}
      </p>
    </div>
  )
}
