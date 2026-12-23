/**
 * Le radar (`/client/prestataires/radar`) : on se localise, le radar émet, puis les résultats.
 * Au passage, la liste se monte sous le radar pendant que sa feuille monte du bas : pas
 * d'écran blanc, pas de saut.
 */
import { useEffect, useState } from 'react'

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
  const [sortie, setSortie] = useState(false)

  // On arrive ici en touchant « Chercher près de moi » : la question du navigateur est attendue.
  useEffect(() => {
    if (statut === 'idle') void demander()
  }, [statut, demander])

  const resultats = Boolean(point && recherche.rayon)
  return (
    <>
      {point && recherche.rayon && !sortie && (
        <Resultats
          point={point}
          rayon={recherche.rayon}
          recherche={recherche}
          surChanger={(suite) => surRecherche({ ...recherche, ...suite })}
          surRelancer={() => surRecherche({ ...recherche, rayon: undefined })}
        />
      )}
      {(!resultats || sortie) && (
        <Balayage
          point={point}
          etat={etat}
          demander={demander}
          metier={recherche.metier}
          sortie={sortie && resultats}
          surFin={(rayon) => {
            setSortie(true)
            surRecherche({ ...recherche, rayon })
          }}
          surSortie={() => setSortie(false)}
          surQuitter={surQuitter}
        />
      )}
    </>
  )
}
