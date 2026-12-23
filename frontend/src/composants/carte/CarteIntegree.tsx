/**
 * CarteIntegree — une carte DANS la page (Leaflet + fond OpenStreetMap), jamais un lien vers
 * Google Maps, Waze ou Plans. Leaflet est chargé à la demande (code découpé) : un gris chaud
 * qui pulse tient la place le temps du chargement.
 *
 *   <CarteIntegree
 *     marqueurs={[
 *       { id: 'moi', genre: 'vous', point: { latitude, longitude }, libelle: 'Vous', rayon_m: 30 },
 *       { id: p.id, genre: 'pastille', point: p.position_approx, metier: 'plomberie', libelle: p.nom, actif },
 *       { id: 'lieu', genre: 'epingle', point, libelle: 'Lieu de la demande', deplacable: true },
 *       { id: 'zone', genre: 'zone', point, rayon_m: 150, libelle: 'Zone approximative' },
 *     ]}
 *     ajuster            // cadre tous les marqueurs (sinon `centre` + `zoom`, 14 par défaut)
 *     hauteur={280}      // ou '50dvh' ; ou une classe h-… dans className
 *     interactions={false}  // aperçu figé
 *     ligne={chemin}     // le chemin (2 points ou plus), trait plein bordé de blanc
 *     surClicMarqueur={(id) => …} surClicCarte={(point) => …} surDeplacement={(id, point) => …}
 *   />
 *
 * Marqueurs aux couleurs v5 : point bleu pulsé « Vous », épingle rouge BARA'CHAP, pastilles de
 * la couleur du service (`styleMetier`), zone ronde pour une position approximative. Le détail
 * des props est dans `types.ts` (`ProprietesCarte`, `MarqueurCarte`). Attribution OSM affichée ;
 * fond configurable par `VITE_TUILES_URL`.
 */
import { lazy, Suspense } from 'react'

import { cn } from '@/lib/utils'

import type { ProprietesCarte } from './types'

const CarteLeaflet = lazy(() => import('./CarteLeaflet'))

export function CarteIntegree(proprietes: ProprietesCarte) {
  const { hauteur = 240, className, libelle = 'Carte' } = proprietes
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-label={`${libelle} : chargement…`}
          className={cn('animate-pulse rounded-2xl bg-[#ece6df]', className)}
          style={className?.match(/\bh-/) ? undefined : { height: hauteur }}
        />
      }
    >
      <CarteLeaflet {...proprietes} />
    </Suspense>
  )
}
