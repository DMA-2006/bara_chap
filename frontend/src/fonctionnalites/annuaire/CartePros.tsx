/**
 * La carte des pros (résultats du radar, côté de l'annuaire sur ordinateur) : « Vous » en bleu,
 * une pastille par pro à la couleur de son service. Toucher une pastille montre sa carte en bas.
 */
import { X } from '@phosphor-icons/react'
import { useMemo } from 'react'

import type { PrestataireResume } from '@/api/annuaire'
import type { Metier } from '@/api/demandes'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import type { MarqueurCarte } from '@/composants/carte/types'
import type { PointGeo } from '@/lib/geo/distance'
import { cn } from '@/lib/utils'

import { CartePrestataire } from './CartePrestataire'
import { metierAffiche } from './presentation'

export function CartePros({
  pros,
  vous,
  metier,
  survole,
  choisi,
  surChoix,
  className,
}: {
  pros: readonly PrestataireResume[]
  vous: PointGeo | null
  metier?: Metier | undefined
  /** Le pro survolé dans la liste : sa pastille grossit. */
  survole?: string | null
  choisi: string | null
  surChoix: (id: string | null) => void
  className?: string
}) {
  const marqueurs = useMemo(() => {
    const liste: MarqueurCarte[] = pros.flatMap((p) =>
      p.position_approx
        ? [
            {
              id: p.id,
              genre: 'pastille' as const,
              point: p.position_approx,
              metier: metierAffiche(p.metiers, metier),
              libelle: p.nom,
              actif: p.id === choisi || p.id === survole,
            },
          ]
        : [],
    )
    if (vous) liste.push({ id: 'vous', genre: 'vous', point: vous, libelle: 'Vous' })
    return liste
  }, [pros, vous, metier, choisi, survole])
  const ouvert = pros.find((p) => p.id === choisi)

  return (
    <div className={cn('relative overflow-hidden rounded-2xl shadow-carte', className)}>
      <CarteIntegree
        libelle="Carte des pros (positions approximatives)"
        marqueurs={marqueurs}
        centre={vous}
        ajuster
        className="h-full"
        surClicMarqueur={(id) => surChoix(id === choisi ? null : id)}
        surClicCarte={() => surChoix(null)}
      />
      {ouvert && (
        <div className="absolute inset-x-3 bottom-6 z-10 animate-apparition">
          <CartePrestataire key={ouvert.id} balise="div" prestataire={ouvert} metier={metier} />
          <button
            type="button"
            onClick={() => surChoix(null)}
            aria-label="Fermer la fiche"
            className="absolute -top-4 right-2 flex size-11 items-center justify-center focus-visible:outline-none"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-encre text-white shadow-flottant">
              <X className="size-4" weight="bold" aria-hidden />
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
