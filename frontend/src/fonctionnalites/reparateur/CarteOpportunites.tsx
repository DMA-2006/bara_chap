/**
 * Les opportunités sur la carte intégrée : un cercle approximatif par commune (le centre de la
 * commune, jamais l'adresse du client), une pastille à toucher pour voir ses besoins dessous,
 * et le point « Vous » à la position de travail.
 */
import { useState } from 'react'

import { METIERS } from '@/api/demandes'
import type { Opportunite } from '@/api/opportunites'
import type { MaPosition } from '@/api/geo'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import type { MarqueurCarte } from '@/composants/carte/types'
import { styleMetier } from '@/composants/icones-metiers'
import { TuileMetier } from '@/composants/TuileMetier'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { Pastille } from '@/composants/ui/pastille'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'

import { grouperParCommune, libelleDistance } from './filtres-opportunites'

/** Rayon des cercles : une zone, pas un point. */
const RAYON_ZONE_M = 900

export function CarteOpportunites({
  opportunites,
  position,
}: {
  opportunites: readonly Opportunite[]
  position: MaPosition | null
}) {
  const groupes = grouperParCommune(opportunites)
  const [choisie, setChoisie] = useState<string | null>(null)
  const groupe = groupes.find((g) => g.commune === choisie) ?? groupes[0]

  const marqueurs: MarqueurCarte[] = groupes.flatMap((g) => {
    const point = CENTRES_COMMUNES[g.commune]
    const metier = g.opportunites[0]!.metier
    const couleur = styleMetier(metier).teinte
    const libelle = `${libelleCommune(g.commune)} · ${g.opportunites.length} besoin${g.opportunites.length > 1 ? 's' : ''}`
    return [
      { id: `zone-${g.commune}`, genre: 'zone', point, rayon_m: RAYON_ZONE_M, couleur, libelle },
      { id: g.commune, genre: 'pastille', point, metier, couleur, libelle, actif: g.commune === groupe?.commune },
    ]
  })
  if (position) {
    marqueurs.push({
      id: 'vous',
      genre: 'vous',
      point: { latitude: position.latitude, longitude: position.longitude },
      libelle: 'Vous',
    })
  }

  return (
    <div className="space-y-4">
      <CarteIntegree
        libelle="Carte des besoins près de moi"
        marqueurs={marqueurs}
        ajuster
        hauteur="min(58dvh, 460px)"
        surClicMarqueur={(id) => id !== 'vous' && setChoisie(id)}
        className="overflow-hidden rounded-2xl shadow-carte"
      />
      {groupe && (
        <ListeGroupee
          titre={libelleCommune(groupe.commune)}
          pied="Zones approximatives : l’adresse est donnée quand BARA’CHAP vous confie la mission."
        >
          {groupe.opportunites.map((o) => (
            <LigneListe
              key={o.id}
              visuel={<TuileMetier metier={o.metier} taille="sm" />}
              titre={METIERS[o.metier]}
              sousTitre={o.description}
              valeur={o.deja_interesse ? <Pastille ton="succes">Intéressé</Pastille> : libelleDistance(o.distance_km)}
            />
          ))}
        </ListeGroupee>
      )}
    </div>
  )
}
