/**
 * Le lieu d'une demande, dans le dossier de l'équipe : mini carte intégrée (épingle rouge du lieu
 * et, quand leur position publiée est connue, les prestataires intéressés ou consultés), Plus Code
 * copiable, commune et repère. Sans point GPS : la zone de la commune. Aucun lien externe.
 */
import { useNavigate } from '@tanstack/react-router'
import { MapPin, Signpost } from '@phosphor-icons/react'

import type { Commune } from '@/api/types'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import { EtiquettePlusCode } from '@/composants/carte/EtiquettePlusCode'
import type { MarqueurCarte } from '@/composants/carte/types'
import { TuileIcone } from '@/composants/TuileIcone'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'
import type { PointGeo } from '@/lib/geo/distance'
import { libelleCommune } from '@/lib/geo/useCommuneProche'

import { type DistanceConnue, libelleDistance } from './carte'

export type PrestataireSurCarte = {
  id: string
  nom: string
  point: PointGeo
  distance?: DistanceConnue | undefined
}

/** Rayon de la zone dessinée quand seule la commune est connue. */
const RAYON_COMMUNE_M = 1500

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase())
    .join('')

export function LieuDemande({
  point,
  commune,
  repere,
  prestataires,
}: {
  point: PointGeo | null
  commune: Commune
  repere: string | null
  prestataires: readonly PrestataireSurCarte[]
}) {
  const naviguer = useNavigate()
  const nomCommune = libelleCommune(commune)
  const lieu: MarqueurCarte = point
    ? { id: 'lieu', genre: 'epingle', point, libelle: 'Lieu de la demande' }
    : {
        id: 'lieu',
        genre: 'zone',
        point: CENTRES_COMMUNES[commune],
        rayon_m: RAYON_COMMUNE_M,
        libelle: `Commune de ${nomCommune} (lieu exact inconnu)`,
      }
  const marqueurs: MarqueurCarte[] = [
    ...prestataires.map((p): MarqueurCarte => ({
      id: p.id,
      genre: 'pastille',
      point: p.point,
      couleur: '#3B302C',
      initiales: initiales(p.nom),
      libelle: `${p.nom}${p.distance ? `, à ${libelleDistance(p.distance)}` : ''} (position approximative)`,
    })),
    lieu,
  ]

  return (
    <section aria-labelledby="lieu-demande" className="overflow-hidden rounded-2xl bg-card shadow-carte">
      <h2 id="lieu-demande" className="sr-only">
        Lieu
      </h2>
      <CarteIntegree
        marqueurs={marqueurs}
        ajuster={prestataires.length > 0}
        centre={lieu.point}
        zoom={point ? 15 : 13}
        hauteur={220}
        libelle="Carte du lieu de la demande"
        surClicMarqueur={(id) => {
          if (id !== 'lieu') void naviguer({ to: '/equipe/reparateurs/$reparateurId', params: { reparateurId: id } })
        }}
      />
      <div className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <TuileIcone icone={MapPin} teinte="marque" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold">{nomCommune}</p>
            {!point && <p className="text-[13px] text-muted-foreground">Pas de point GPS : la commune seulement.</p>}
          </div>
        </div>
        {repere && (
          <div className="flex items-start gap-3">
            <TuileIcone icone={Signpost} teinte="orange" />
            <p className="min-w-0 pt-1 text-sm font-medium break-words">{repere}</p>
          </div>
        )}
        {point && <EtiquettePlusCode point={point} commune={nomCommune} className="w-full justify-between" />}
        {prestataires.length > 0 && (
          <ul className="space-y-1 border-t pt-3" aria-label="Prestataires autour du lieu">
            {prestataires.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium">{p.nom}</span>
                {p.distance && (
                  <span className="shrink-0 font-semibold text-muted-foreground tabular-nums">
                    {libelleDistance(p.distance)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
