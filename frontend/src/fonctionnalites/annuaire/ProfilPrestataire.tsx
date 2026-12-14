/**
 * Profil public d'un prestataire, vu par un client : qui il est, ce qu'il fait, où, quand,
 * ses réalisations ; puis l'appeler, lui écrire sur WhatsApp, ou lui confier un besoin. La carte
 * montre une zone de 150 m, jamais un point : la position exacte n'est pas publiée.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, CaretLeft, MapPin, Phone, SealCheck, WhatsappLogo, Wrench } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'

import { badgesConnus, requetePrestataire } from '@/api/annuaire'
import { METIERS } from '@/api/demandes'
import { ErreurApi, messageErreur } from '@/api/erreurs'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import type { MarqueurCarte } from '@/composants/carte/types'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Carte, Rubrique } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { Pastille } from '@/composants/ui/pastille'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { usePosition } from '@/lib/geo/usePosition'
import { useMaintenant } from '@/lib/maintenant'
import { cn } from '@/lib/utils'

import { BadgesConfiance } from './BadgesConfiance'
import { lienAppel, lienWhatsApp } from './contact'
import { GalerieRealisations } from './GalerieRealisations'
import { lignesHoraires, ouverture } from './horaires'
import { PhotoPrestataire } from './PhotoPrestataire'
import { distancePrestataire, membreDepuis, missions } from './presentation'

const RETOUR = { to: '/client/prestataires', libelle: 'Trouver un pro' } as const

/** « Appeler » et « WhatsApp » façon fiche contact iOS : l'icône au-dessus du mot. */
const CONTACT = 'h-[68px] flex-col gap-1 rounded-2xl text-[13px]'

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
        <EnTetePage retour={RETOUR} titre="Profil" />
        <Chargement lignes={3} />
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

  return (
    <section className="space-y-6">
      <div className="space-y-5">
        <GrandRetour />
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="relative animate-ressort">
            <PhotoPrestataire
              prestataire={p}
              className="size-36 text-4xl shadow-flottant ring-[5px] sm:size-40 sm:text-5xl"
            />
            <TuileMetier
              metier={p.metiers[0] ?? 'autre'}
              className="absolute right-0 bottom-0 ring-4 ring-background"
            />
          </span>
          <div className="space-y-1.5">
            <h1 className="flex items-center justify-center gap-2 text-[30px] leading-tight font-bold tracking-tight sm:text-[34px]">
              {p.nom}
              {valide && (
                <SealCheck className="size-6 shrink-0 text-succes" weight="fill" aria-label="Validé par BARA’CHAP" />
              )}
            </h1>
            <p className="text-[16px] text-muted-foreground">{p.metiers.map((m) => METIERS[m]).join(' · ')}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Pastille ton={p.disponible ? 'succes' : 'neutre'} taille="md">
              {p.disponible ? 'Disponible' : 'Occupé'}
            </Pastille>
            {distance && (
              <Pastille ton="marque" icone={MapPin} taille="md">
                {distance} de vous
              </Pastille>
            )}
            <Pastille icone={Wrench} taille="md">
              {missions(p.nb_missions_terminees)}
            </Pastille>
          </div>
        </div>

        <div className="mx-auto grid max-w-md grid-cols-2 gap-2.5">
          {appel && (
            <a href={appel} className={cn(variantesBouton({ variante: 'contour' }), CONTACT)}>
              <Phone className="size-6 text-primary" weight="fill" aria-hidden /> Appeler
            </a>
          )}
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(variantesBouton({ variante: 'contour' }), CONTACT)}
            >
              <WhatsappLogo className="size-6 text-succes" weight="fill" aria-hidden /> WhatsApp
            </a>
          )}
          <Link
            to="/client/demandes/nouvelle"
            search={{ ...(p.metiers[0] ? { categorie: p.metiers[0] } : {}), pour: p.nom }}
            className={cn(variantesBouton({ taille: 'grande' }), 'col-span-2')}
          >
            Lui confier un besoin <ArrowRight className="size-5" weight="bold" aria-hidden />
          </Link>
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
