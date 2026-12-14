/**
 * La carte des demandes en cours (tableau de bord de l'équipe) : une pastille par demande, de la
 * couleur de son service ; un clic ouvre le dossier. En option (`?pros=1` dans l'adresse), les
 * prestataires de l'annuaire, à leur position publiée (arrondie) ; un clic ouvre leur fiche.
 * Tout reste dans l'application : aucun lien vers un service de cartes externe.
 */
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { MapTrifold } from '@phosphor-icons/react'

import { METIERS } from '@/api/demandes'
import { requeteFile, requetePrestatairesCarte } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import type { MarqueurCarte } from '@/composants/carte/types'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { cn } from '@/lib/utils'

import { ecarterSuperposees, epinglesDemandes, legendeServices, sansPosition } from './carte'

/** La couleur des prestataires : encre chaude, distincte des couleurs de service. */
const COULEUR_PRESTATAIRE = '#3B302C'

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase())
    .join('')

function Interrupteur({ actif, surChangement }: { actif: boolean; surChangement: (actif: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      onClick={() => surChangement(!actif)}
      className="group inline-flex h-11 items-center gap-2.5 rounded-full pr-1 pl-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Prestataires
      <span
        aria-hidden
        className={cn(
          'relative inline-flex h-[30px] w-[50px] items-center rounded-full p-0.5 transition-colors duration-200',
          actif ? 'bg-succes' : 'bg-[#E3DCD7]',
        )}
      >
        <span
          className={cn(
            'size-[26px] rounded-full bg-white shadow-[0_2px_4px_rgb(0_0_0/0.18)] transition-transform duration-200',
            actif && 'translate-x-5',
          )}
        />
      </span>
    </button>
  )
}

export function CarteDemandes({ prestataires }: { prestataires: boolean }) {
  const naviguer = useNavigate()
  const { data: demandes, error } = useQuery(requeteFile(undefined))
  const { data: pros } = useQuery({ ...requetePrestatairesCarte, enabled: prestataires })

  const epingles = ecarterSuperposees(epinglesDemandes(demandes ?? []))
  const legende = legendeServices(epingles)
  const manquantes = sansPosition(demandes ?? [])
  const prosAffiches = prestataires ? (pros ?? []).filter((p) => p.position_approx !== null) : []

  const marqueurs: MarqueurCarte[] = [
    ...prosAffiches.map((p): MarqueurCarte => ({
      id: `p:${p.id}`,
      genre: 'pastille',
      point: p.position_approx!,
      libelle: `${p.nom}, prestataire (position approximative)`,
      couleur: COULEUR_PRESTATAIRE,
      initiales: initiales(p.nom),
    })),
    ...epingles.map((e): MarqueurCarte => ({
      id: `d:${e.id}`,
      genre: 'pastille',
      point: { latitude: e.latitude, longitude: e.longitude },
      libelle: `${e.titre}, ${METIERS[e.metier]}`,
      couleur: e.couleur,
      metier: e.metier,
    })),
  ]

  const ouvrir = (id: string) => {
    const [genre, cle = ''] = id.split(':')
    if (genre === 'd') void naviguer({ to: '/equipe/demandes/$demandeId', params: { demandeId: cle } })
    if (genre === 'p') void naviguer({ to: '/equipe/reparateurs/$reparateurId', params: { reparateurId: cle } })
  }

  return (
    <section aria-labelledby="carte-demandes" className="overflow-hidden rounded-2xl bg-card shadow-carte">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3 sm:px-5">
        <div className="flex items-center gap-3">
          <TuileIcone icone={MapTrifold} teinte="vert" />
          <div>
            <h2 id="carte-demandes" className="text-[19px] leading-tight font-bold tracking-tight">
              Carte des demandes
            </h2>
            <p className="text-[13px] text-muted-foreground">
              {demandes ? `${epingles.length} en cours sur la carte` : 'Chargement…'}
            </p>
          </div>
        </div>
        <Interrupteur
          actif={prestataires}
          surChangement={(actif) =>
            void naviguer({ to: '/equipe', search: actif ? { pros: 1 } : {}, replace: true, resetScroll: false })
          }
        />
      </div>

      {error && !demandes ? (
        <div className="px-5 pb-5">
          <Alerte>{messageErreur(error)}</Alerte>
        </div>
      ) : (
        <CarteIntegree
          marqueurs={marqueurs}
          ajuster
          hauteur="clamp(300px, 46vh, 440px)"
          libelle="Carte des demandes en cours"
          surClicMarqueur={ouvrir}
        />
      )}

      <ul className="flex flex-wrap items-center gap-1.5 px-4 py-3 sm:px-5" aria-label="Légende">
        {legende.map(({ metier, nombre }) => (
          <li
            key={metier}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted/70 pr-2.5 pl-1 text-xs font-semibold"
          >
            <TuileMetier metier={metier} taille="xs" className="size-6 rounded-full" />
            {METIERS[metier]}
            <span className="text-muted-foreground tabular-nums">{nombre}</span>
          </li>
        ))}
        {prestataires && (
          <li className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted/70 pr-2.5 pl-1 text-xs font-semibold">
            <span
              aria-hidden
              className="flex size-6 items-center justify-center rounded-full text-[9px] font-bold text-white"
              style={{ background: COULEUR_PRESTATAIRE }}
            >
              AB
            </span>
            Prestataire
            <span className="text-muted-foreground tabular-nums">{prosAffiches.length}</span>
          </li>
        )}
        {manquantes > 0 && (
          <li className="text-xs text-muted-foreground">
            {manquantes} sans point GPS (non affichée{manquantes > 1 ? 's' : ''})
          </li>
        )}
      </ul>
    </section>
  )
}
