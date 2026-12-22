/**
 * Les résultats du radar : du plus proche au plus loin, en liste ou sur la carte intégrée (les
 * deux côte à côte sur ordinateur). Service et rayon se changent d'un toucher.
 */
import { Broadcast, ListBullets, MapPinLine, MapTrifold, Plus } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'

import { requeteAutour } from '@/api/annuaire'
import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { FeuilleCommunes } from '@/composants/carte/FeuilleCommunes'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { EtatVide } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'
import type { PointGeo } from '@/lib/geo/distance'
import { useCommuneProche } from '@/lib/geo/useCommuneProche'
import { definirPosition } from '@/lib/geo/usePosition'
import { cn } from '@/lib/utils'

import { CartePrestataire } from '../CartePrestataire'
import { CartePros } from '../CartePros'
import { ChoixService } from '../ChoixService'
import { GRAND_ECRAN, useMedia } from '../requeteMedia'
import { SqueletteCartes } from '../Squelettes'
import type { RechercheRadar } from './recherche'
import { LIBELLES_RAYON, type Rayon, RAYONS, rayonKm } from './placement'

const VUES = [
  { vue: 'liste', libelle: 'Liste', icone: ListBullets },
  { vue: 'carte', libelle: 'Carte', icone: MapTrifold },
] as const

export function Resultats({
  point,
  rayon,
  recherche,
  surChanger,
  surRelancer,
}: {
  point: PointGeo
  rayon: Rayon
  recherche: RechercheRadar
  surChanger: (suite: Partial<RechercheRadar>) => void
  surRelancer: () => void
}) {
  const { metier, vue = 'liste' } = recherche
  const { data, isPending, error, refetch } = useQuery(requeteAutour(point, { metier }))
  const grand = useMedia(GRAND_ECRAN)
  const commune = useCommuneProche(point.latitude, point.longitude)
  const [feuille, setFeuille] = useState(false)
  const [survole, setSurvole] = useState<string | null>(null)
  const [choisi, setChoisi] = useState<string | null>(null)

  const pros = useMemo(
    () => (data ?? []).filter((p) => p.distance_km !== null && p.distance_km <= rayonKm(rayon)),
    [data, rayon],
  )
  const carte = (className: string) => (
    <CartePros
      pros={pros}
      vous={point}
      metier={metier}
      survole={survole}
      choisi={choisi}
      surChoix={setChoisi}
      className={className}
    />
  )

  return (
    <section className="animate-fondu space-y-5">
      <GrandTitre
        retour={{ to: '/client/prestataires', libelle: 'Pros' }}
        titre={
          data
            ? pros.length > 0
              ? `${pros.length} pro${pros.length > 1 ? 's' : ''} près de vous`
              : 'Personne ici'
            : '…'
        }
        action={
          <button
            type="button"
            onClick={surRelancer}
            className={variantesBouton({ variante: 'doux', taille: 'petite' })}
          >
            <Broadcast className="size-[18px]" weight="bold" aria-hidden /> Relancer
          </button>
        }
      />

      <button
        type="button"
        onClick={() => setFeuille(true)}
        className={cn(variantesBouton({ variante: 'contour' }), 'h-11 max-w-full px-4')}
      >
        <MapPinLine className="size-5 text-primary" weight="fill" aria-hidden />
        <span className="truncate">{commune.dansLePays === false ? 'Hors de Côte d’Ivoire' : commune.libelle}</span>
        <span className="font-bold text-primary">Changer</span>
      </button>

      <ChoixService choisi={metier} surChoix={(m) => surChanger({ metier: m })} />

      <div
        role="group"
        aria-label="Distance"
        className="-mx-4 flex gap-1.5 defile-x px-4 pt-0.5 pb-1.5 sm:gap-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0.5"
      >
        {RAYONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={r === rayon}
            onClick={() => surChanger({ rayon: r })}
            className={cn(
              'h-11 shrink-0 rounded-full px-3 text-sm font-semibold sm:px-4 sm:text-[15px] transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              r === rayon ? 'bg-primary text-white shadow-rouge' : 'bg-card shadow-carte',
            )}
          >
            {LIBELLES_RAYON[r]}
          </button>
        ))}
      </div>

      {!grand && (
        <div role="group" aria-label="Affichage" className="grid grid-cols-2 gap-1 rounded-full bg-border/70 p-1">
          {VUES.map(({ vue: v, libelle, icone: Icone }) => (
            <button
              key={v}
              type="button"
              aria-pressed={v === vue}
              onClick={() => surChanger({ vue: v })}
              className={cn(
                'flex h-11 items-center justify-center gap-2 rounded-full text-[15px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                v === vue ? 'bg-card shadow-carte' : 'text-muted-foreground',
              )}
            >
              <Icone className="size-5" weight={v === vue ? 'fill' : 'bold'} aria-hidden /> {libelle}
            </button>
          ))}
        </div>
      )}

      {isPending && <SqueletteCartes nombre={3} />}
      {error && !data && (
        <div className="space-y-3">
          <Alerte>{messageErreur(error)}</Alerte>
          <Bouton variante="contour" onClick={() => void refetch()}>
            Réessayer
          </Bouton>
        </div>
      )}

      {data && pros.length === 0 && (
        <EtatVide
          mascotte
          titre={metier ? `Pas encore de pro en ${METIERS[metier].toLowerCase()} ici` : 'Pas encore de pro ici'}
          texte="Cherchez plus loin, ou dites ce qu’il vous faut : on trouve pour vous."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {data.length > 0 && (
                <Bouton variante="contour" onClick={() => surChanger({ rayon: 'ville' })}>
                  Toute la ville
                </Bouton>
              )}
              <Link
                to="/client/demandes/nouvelle"
                search={metier ? { categorie: metier } : {}}
                className={variantesBouton()}
              >
                <Plus className="size-4" weight="bold" aria-hidden /> Exposer un besoin
              </Link>
            </div>
          }
        />
      )}

      {pros.length > 0 && (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-6">
          {(grand || vue === 'liste') && (
            <ul className="echelon grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {pros.map((p) => (
                <CartePrestataire
                  key={p.id}
                  prestataire={p}
                  metier={metier}
                  actif={grand && p.id === choisi}
                  surSurvol={setSurvole}
                />
              ))}
            </ul>
          )}
          {grand ? carte('sticky top-6 h-[calc(100dvh-3rem)] max-h-[680px]') : vue === 'carte' && carte('h-[62dvh]')}
        </div>
      )}

      <FeuilleCommunes
        ouverte={feuille}
        surFermeture={() => setFeuille(false)}
        choisie={commune.commune}
        surChoix={(c) => {
          definirPosition(CENTRES_COMMUNES[c], 'commune', c)
          surRelancer()
        }}
      />
    </section>
  )
}
