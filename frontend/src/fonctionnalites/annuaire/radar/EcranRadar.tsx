/** Le radar (`/client/prestataires/radar`) : on se localise, on balaie, puis les résultats. */
import { useEffect } from 'react'

import { usePosition } from '@/lib/geo/usePosition'

import { Balayage } from './Balayage'
import type { RechercheRadar } from './recherche'
import { Resultats } from './Resultats'

export function EcranRadar({
  recherche,
  surRecherche,
  surQuitter,
}: {
  recherche: RechercheRadar
  surRecherche: (recherche: RechercheRadar) => void
  surQuitter: () => void
}) {
  const { etat, point, demander } = usePosition()
  const { statut } = etat

  // On arrive ici en touchant « Chercher autour de moi » : la question du navigateur est attendue.
  useEffect(() => {
    if (statut === 'idle') void demander()
  }, [statut, demander])

  if (point && recherche.rayon) {
    return (
      <Resultats
        point={point}
        rayon={recherche.rayon}
        recherche={recherche}
        surChanger={(suite) => surRecherche({ ...recherche, ...suite })}
        surRelancer={() => surRecherche({ ...recherche, rayon: undefined })}
      />
    )
  }
  return (
    <Balayage
      point={point}
      etat={etat}
      demander={demander}
      metier={recherche.metier}
      surFin={(rayon) => surRecherche({ ...recherche, rayon })}
      surQuitter={surQuitter}
    />
  )
}
