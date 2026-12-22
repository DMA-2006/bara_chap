/**
 * Profil public d'un prestataire, vu par un client : qui il est, ce qu'il fait, où, quand,
 * ses réalisations ; puis l'appeler, lui écrire sur WhatsApp, ou lui confier un besoin. La carte
 * montre une zone de 150 m, jamais un point : la position exacte n'est pas publiée.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, CaretLeft, type Icon, MapPin, Phone, SealCheck, WhatsappLogo, Wrench } from '@phosphor-icons/react'
import { type ReactNode, useMemo, useState } from 'react'

import { badgesConnus, requetePrestataire } from '@/api/annuaire'
import { METIERS } from '@/api/demandes'
import { ErreurApi, messageErreur } from '@/api/erreurs'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import type { MarqueurCarte } from '@/composants/carte/types'
import { styleMetier } from '@/composants/icones-metiers'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Carte, Rubrique } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { EtatVide } from '@/composants/ui/etat'
import { Pastille } from '@/composants/ui/pastille'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { usePosition } from '@/lib/geo/usePosition'
import { useMaintenant } from '@/lib/maintenant'
import { cn } from '@/lib/utils'

import { AnneauConfiance, BadgesConfiance } from './BadgesConfiance'
import { lienAppel, lienWhatsApp } from './contact'
import { GalerieRealisations } from './GalerieRealisations'
import { lignesHoraires, ouverture } from './horaires'
import { PhotoPrestataire } from './PhotoPrestataire'
import { distancePrestataire, membreDepuis } from './presentation'
import { SqueletteProfil } from './Squelettes'

const RETOUR = { to: '/client/prestataires', libelle: 'Trouver un pro' } as const

/** Un chiffre du profil : la valeur en gros, le mot dessous. */
function Chiffre({ libelle, icone: Icone, children }: { libelle: string; icone: Icon; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-2">
      <dt className="sr-only">{libelle}</dt>
      <dd className="flex items-center gap-1 text-[17px] font-bold tabular-nums">
        <Icone className="size-4 text-primary" weight="fill" aria-hidden />
        {children}
      </dd>
      <dd aria-hidden className="text-[12px] font-medium text-muted-foreground">
        {libelle}
      </dd>
    </div>
  )
}

/** Un bouton rond façon fiche contact iOS : l'icône dans un rond, le mot dessous. */
function RondContact({
  href,
  libelle,
  icone: Icone,
  ton,
  externe = false,
}: {
  href: string
  libelle: string
  icone: Icon
  ton: string
  externe?: boolean
}) {
  return (
    <a
      href={href}
      {...(externe ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="group flex w-16 flex-col items-center gap-1.5 rounded-2xl text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        className={cn(
          'grid size-14 place-items-center rounded-full transition-transform duration-150 group-active:scale-90',
          ton,
        )}
      >
        <Icone className="size-6" weight="fill" aria-hidden />
      </span>
      {libelle}
    </a>
  )
}

function GrandRetour() {
  return (
    <Link
      to={RETOUR.to}
      className="-mx-1 inline-flex h-11 items-center gap-0.5 rounded-full pr-3 pl-0.5 text-[16px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <CaretLeft className="size-[22px]" weight="bold" aria-hidden /> {RETOUR.libelle}
    </Link>
  )
}

export function ProfilPrestataire({ prestataireId }: { prestataireId: string }) {
  const { point } = usePosition({ auto: true })
  const {
    data: p,
    isPending,
    error,
  } = useQuery({
    ...requetePrestataire(prestataireId, point),
    // La position arrive après la fiche : on garde la fiche affichée en attendant la distance.
    placeholderData: keepPreviousData,
  })
  const [photoOuverte, setPhotoOuverte] = useState<number | null>(null)
  const maintenant = useMaintenant()
  const zone = p?.position_approx
  const nom = p?.nom ?? ''
  const marqueurs = useMemo<MarqueurCarte[]>(
    () => (zone ? [{ id: 'zone', genre: 'zone', point: zone, rayon_m: 150, libelle: nom }] : []),
    [zone, nom],
  )

  if (isPending) {
    return (
      <section className="space-y-5">
        <GrandRetour />
        <SqueletteProfil />
      </section>
    )
  }
  if (!p) {
    const introuvable = error instanceof ErreurApi && error.statut === 404
    return (
      <section className="space-y-5">
        <EnTetePage retour={RETOUR} titre="Profil" />
        {introuvable ? (
          <EtatVide
            illustration="magnifying-glass-tilted-left"
            titre="Ce prestataire n’est plus dans l’annuaire"
            texte="Il a pu suspendre son activité. Cherchez un autre pro du même service."
          />
        ) : (
          <Alerte>{messageErreur(error)}</Alerte>
        )}
      </section>
    )
  }

  const appel = lienAppel(p.telephone)
  const whatsapp = lienWhatsApp(
    p.telephone,
    `Bonjour ${p.nom}, je vous ai trouvé sur BARA’CHAP. J’ai besoin d’un service en ${METIERS[p.metiers[0] ?? 'autre'].toLowerCase()}.`,
  )
  const horaires = lignesHoraires(p.horaires)
  const etat = ouverture(p.horaires, maintenant)
  const valide = badgesConnus(p.badges).includes('valide')
  const distance = distancePrestataire(p)
  const centre = p.communes[0] ? libelleCommune(p.communes[0]) : 'sa commune'

  const service = p.metiers[0] ?? 'autre'
  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <GrandRetour />
        <div className="animate-apparition overflow-hidden rounded-[28px] bg-card shadow-carte">
          {/* Un bandeau de la couleur du service, traversé d'ondes très douces. */}
          <div
            className={cn(
              'relative h-28 bg-[repeating-radial-gradient(circle_at_50%_130%,transparent_0_30px,rgb(255_255_255/0.35)_30px_31px)] sm:h-32',
              styleMetier(service).doux,
            )}
          />
          <div className="flex flex-col items-center px-5 pb-6 text-center sm:px-8">
            <span className="relative -mt-16 animate-ressort sm:-mt-[72px]">
              <PhotoPrestataire
                prestataire={p}
                className="size-32 text-4xl shadow-flottant ring-[5px] ring-card sm:size-36 sm:text-5xl"
              />
              <TuileMetier metier={service} className="absolute right-0 bottom-0 ring-4 ring-card" />
            </span>
            <h1 className="mt-3 flex items-center justify-center gap-2 text-[28px] leading-tight font-bold tracking-tight sm:text-[34px]">
              {p.nom}
              {valide && (
                <SealCheck className="size-6 shrink-0 text-succes" weight="fill" aria-label="Validé par BARA’CHAP" />
              )}
            </h1>
            <p className="mt-1 text-[16px] text-muted-foreground">{p.metiers.map((m) => METIERS[m]).join(' · ')}</p>
            <Pastille ton={p.disponible ? 'succes' : 'neutre'} taille="md" className="mt-3">
              {p.disponible ? 'Disponible' : 'Occupé'}
            </Pastille>

            <dl className="mt-5 grid w-full max-w-md grid-cols-3 divide-x divide-border/70 rounded-2xl bg-muted/60 py-3">
              <Chiffre libelle="de vous" icone={MapPin}>
                {distance ? distance.replace(/^à /, '') : '—'}
              </Chiffre>
              <Chiffre libelle={p.nb_missions_terminees > 1 ? 'missions' : 'mission'} icone={Wrench}>
                {p.nb_missions_terminees}
              </Chiffre>
              <div className="flex flex-col items-center justify-center gap-1 px-2">
                <dt className="sr-only">Confiance</dt>
                <dd>
                  <AnneauConfiance badges={p.badges} />
                </dd>
                <dd aria-hidden className="text-[12px] font-medium text-muted-foreground">
                  confiance
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex w-full max-w-md items-start justify-center gap-6">
              {appel && (
                <RondContact href={appel} libelle="Appeler" icone={Phone} ton="bg-primary-doux text-primary-fonce" />
              )}
              {whatsapp && (
                <RondContact
                  href={whatsapp}
                  libelle="WhatsApp"
                  icone={WhatsappLogo}
                  ton="bg-succes/12 text-succes-fonce"
                  externe
                />
              )}
            </div>

            <Link
              to="/client/demandes/nouvelle"
              search={{ ...(p.metiers[0] ? { categorie: p.metiers[0] } : {}), pour: p.nom }}
              className={cn(variantesBouton({ taille: 'grande' }), 'mt-5 w-full max-w-md')}
            >
              Lui confier un besoin <ArrowRight className="size-5" weight="bold" aria-hidden />
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        <div className="space-y-6 lg:order-2 lg:col-span-5">
          {p.position_approx && (
            <Rubrique titre="Où le trouver">
              <div className="overflow-hidden rounded-2xl bg-card shadow-carte">
                <CarteIntegree
                  libelle={`Zone approximative de ${p.nom}`}
                  marqueurs={marqueurs}
                  ajuster
                  zoom={15}
                  interactions={false}
                  hauteur={220}
                  className="rounded-none"
                />
                <div className="space-y-2 p-4">
                  <p className="text-[15px] font-semibold">
                    {p.distance_approx ? `Environ, centre de ${centre}` : 'Zone approximative'}
                  </p>
                  <ul className="flex flex-wrap gap-1.5" aria-label="Zones d’intervention">
                    {p.communes.map((c) => (
                      <li key={c}>
                        <Pastille point={false}>{libelleCommune(c)}</Pastille>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Rubrique>
          )}

          <Rubrique titre="Horaires">
            <Carte className="space-y-4">
              {etat.etat !== 'inconnu' && (
                <p
                  className={cn(
                    'flex items-center gap-2 text-sm font-medium',
                    etat.etat === 'ouvert' ? 'text-succes' : 'text-muted-foreground',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'size-2 rounded-full',
                      etat.etat === 'ouvert' ? 'bg-succes' : 'bg-muted-foreground/50',
                    )}
                  />
                  {etat.etat === 'ouvert'
                    ? `Ouvert maintenant · jusqu’à ${etat.jusqua}`
                    : `Fermé${etat.prochaine ? ` · ouvre ${etat.prochaine}` : ''}`}
                </p>
              )}
              {horaires.length > 0 ? (
                <dl className="divide-y text-sm">
                  {horaires.map((ligne) => (
                    <div key={ligne.jours} className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
                      <dt className="font-medium">{ligne.jours}</dt>
                      <dd className={cn('text-right tabular-nums', ligne.ferme && 'text-muted-foreground')}>
                        {ligne.heures}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Horaires non précisés : appelez pour convenir d’un moment.
                </p>
              )}
            </Carte>
          </Rubrique>
        </div>

        <div className="space-y-6 lg:col-span-7">
          <Rubrique titre={`Réalisations${p.realisations.length > 0 ? ` (${p.realisations.length})` : ''}`}>
            {p.realisations.length > 0 ? (
              <GalerieRealisations
                prestataireId={p.id}
                photos={p.realisations}
                ouverte={photoOuverte}
                surOuvrir={setPhotoOuverte}
              />
            ) : (
              <EtatVide
                illustration="camera"
                titre="Pas encore de photos"
                texte="Ce prestataire n’a pas encore publié ses réalisations."
              />
            )}
          </Rubrique>

          {p.description && (
            <Rubrique titre="À propos">
              <Carte>
                <p className="whitespace-pre-line leading-relaxed">{p.description}</p>
              </Carte>
            </Rubrique>
          )}

          <Rubrique titre="Confiance">
            <Carte className="space-y-3">
              <BadgesConfiance badges={p.badges} />
              <p className="text-sm text-muted-foreground">{membreDepuis(p.membre_depuis)}</p>
            </Carte>
          </Rubrique>
        </div>
      </div>
    </section>
  )
}
