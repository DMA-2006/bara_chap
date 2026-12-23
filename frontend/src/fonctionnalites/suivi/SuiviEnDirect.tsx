/**
 * Le réparateur en route, en direct, pour le client et l'équipe : une carte avec sa position,
 * le lieu et le chemin par la route (temps de trajet écrit dessus), relue toutes les 10 s. N'apparaît que pendant le
 * trajet ; sans signal, la dernière position reste affichée avec un avertissement.
 */
import { useQuery } from '@tanstack/react-query'

import { formaterDuree } from '@/api/itineraires'
import { enRoute, ilYA, initiales, requeteSuiviDemande } from '@/api/suivi'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import type { MarqueurCarte } from '@/composants/carte/types'
import { formaterDistance } from '@/lib/geo/distance'
import { cn } from '@/lib/utils'

const BLEU = '#0A84FF'

export function SuiviEnDirect({
  demandeId,
  nom,
  defaut = 'Votre réparateur',
}: {
  demandeId: string
  nom: string | null | undefined
  /** Le nom à défaut du sien : « Votre réparateur » pour le client, « Le réparateur » pour l'équipe. */
  defaut?: string
}) {
  const { data: suivi } = useQuery(requeteSuiviDemande(demandeId))
  if (!suivi || !enRoute(suivi) || !suivi.position) return null

  const perdu = suivi.etat === 'signal_perdu'
  const qui = nom || defaut
  const km = suivi.distance_route_km ?? suivi.distance_km
  const distance = km === null || km === undefined ? null : formaterDistance(km)
  const duree = suivi.duree_min === null || suivi.duree_min === undefined ? null : formaterDuree(suivi.duree_min)
  const chemin = suivi.chemin ?? (suivi.destination ? [suivi.position, suivi.destination] : null)
  const marqueurs: MarqueurCarte[] = [
    {
      id: 'reparateur',
      genre: 'pastille',
      point: suivi.position,
      libelle: qui,
      initiales: initiales(nom),
      couleur: BLEU,
      actif: true,
    },
  ]
  if (suivi.destination) marqueurs.push({ id: 'lieu', genre: 'epingle', point: suivi.destination, libelle: 'Le lieu' })

  return (
    <section aria-label="Suivi en direct" className="overflow-hidden rounded-2xl bg-card shadow-carte">
      <div className="flex items-center gap-3 p-4">
        <span aria-hidden className="relative flex size-3 shrink-0">
          {!perdu && <span className="absolute inline-flex size-full animate-ping rounded-full bg-succes opacity-60" />}
          <span className={cn('relative inline-flex size-3 rounded-full', perdu ? 'bg-attention' : 'bg-succes')} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{qui} est en route</p>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {perdu
              ? `Signal perdu · dernière position ${suivi.maj_le ? ilYA(suivi.maj_le) : ''}`
              : `En direct · ${suivi.maj_le ? ilYA(suivi.maj_le) : ''}`}
          </p>
        </div>
        {(duree || distance) && (
          <p className="shrink-0 text-right">
            <span className="block text-2xl leading-none font-extrabold tabular-nums">
              {duree ? `${suivi.chemin_approximatif ? '≈ ' : ''}${duree}` : distance}
            </span>
            <span className="text-xs text-muted-foreground">
              {duree ? `${distance ?? ''} par la route` : 'à vol d’oiseau'}
            </span>
          </p>
        )}
      </div>
      <CarteIntegree
        libelle={`Carte : ${qui} et le lieu`}
        hauteur={260}
        marqueurs={marqueurs}
        ligne={chemin}
        etiquetteLigne={duree ?? distance}
        ajuster
        zoom={15}
        className="rounded-none"
      />
    </section>
  )
}
