/**
 * Les prestataires qui ont dit « Je suis intéressé » pour cette demande. L'équipe peut ouvrir
 * leur fiche, les appeler, ou les consulter avec le flux d'offres habituel (`POST /offres`).
 */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CheckCircle, NavigationArrow, Phone } from '@phosphor-icons/react'

import { type InteretInterne, requeteInterets } from '@/api/activite-equipe'
import { METIERS } from '@/api/demandes'
import type { Commune } from '@/api/types'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Pastille } from '@/composants/ui/pastille'
import { ListeCarte, Rubrique } from '@/composants/ui/carte'
import { formaterDateHeure, formaterTelephone } from '@/lib/formats'
import { COMMUNES } from '@/lib/validation'

import { type DistanceConnue, libelleDistance } from './carte'
import { AvatarPrestataire } from './reseau/AvatarPrestataire'

function LigneInteret({
  interet,
  communeDemande,
  distance,
  surConsulter,
}: {
  interet: InteretInterne
  communeDemande: Commune
  distance: DistanceConnue | undefined
  surConsulter?: ((reparateurId: string) => void) | undefined
}) {
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <AvatarPrestataire
          id={interet.reparateur_id}
          nom={interet.nom}
          aPhoto={interet.a_photo}
          className="size-12 text-base"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            to="/equipe/reparateurs/$reparateurId"
            params={{ reparateurId: interet.reparateur_id }}
            className="font-bold hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {interet.nom}
          </Link>
          <p className="text-sm text-muted-foreground">
            {interet.metiers.map((m) => METIERS[m]).join(', ')}
            {' · '}
            {interet.communes.map((c) => COMMUNES[c]).join(', ')}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {distance && (
              <Pastille ton="info" icone={NavigationArrow}>
                {libelleDistance(distance)}
              </Pastille>
            )}
            {interet.disponible ? (
              <Pastille ton="succes">Disponible</Pastille>
            ) : (
              <Pastille ton="neutre">Indisponible</Pastille>
            )}
            {interet.en_regle ? (
              <Pastille ton="succes">En règle</Pastille>
            ) : (
              <Pastille ton="attention">Pas en règle</Pastille>
            )}
            {interet.communes.includes(communeDemande) && <Pastille ton="succes">Dans la commune</Pastille>}
            <span className="text-xs text-muted-foreground/80">intéressé le {formaterDateHeure(interet.cree_le)}</span>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-[3.875rem] sm:pl-0">
        <a
          href={`tel:${interet.telephone}`}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-succes/12 px-3.5 text-sm font-semibold text-succes-fonce tabular-nums transition-colors hover:bg-succes/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Appeler ${interet.nom} au ${formaterTelephone(interet.telephone)}`}
        >
          <Phone className="size-4" weight="fill" aria-hidden />
          {formaterTelephone(interet.telephone)}
        </a>
        {interet.deja_consulte ? (
          <span className="inline-flex h-10 items-center gap-1.5 px-2 text-sm font-medium text-muted-foreground">
            <CheckCircle className="size-4 text-succes" weight="fill" aria-hidden /> Consulté
          </span>
        ) : (
          surConsulter && (
            <Bouton taille="petite" onClick={() => surConsulter(interet.reparateur_id)}>
              Consulter
            </Bouton>
          )
        )}
      </div>
    </li>
  )
}

export function PrestatairesInteresses({
  demandeId,
  communeDemande,
  distances,
  surConsulter,
  aide,
}: {
  demandeId: string
  communeDemande: Commune
  /** Distance de chaque prestataire jusqu'au lieu, quand elle est connue. */
  distances?: ReadonlyMap<string, DistanceConnue> | undefined
  /** Absent quand la consultation n'est pas ouverte (demande pas encore prise en charge, devis envoyé…). */
  surConsulter?: ((reparateurId: string) => void) | undefined
  aide?: string | undefined
}) {
  const { data: interets, error } = useQuery(requeteInterets(demandeId))
  if (error && !interets) {
    return (
      <Rubrique titre="Prestataires intéressés">
        <Alerte>{messageErreur(error)}</Alerte>
      </Rubrique>
    )
  }
  if (!interets || interets.length === 0) return null

  return (
    <Rubrique
      titre={
        <>
          Prestataires intéressés{' '}
          <span className="ml-1 rounded-full bg-primary px-2 py-0.5 align-middle text-xs font-bold text-white tabular-nums">
            {interets.length}
          </span>
        </>
      }
    >
      {aide && <p className="px-1 text-sm text-muted-foreground">{aide}</p>}
      <ListeCarte>
        {interets.map((interet) => (
          <LigneInteret
            key={interet.reparateur_id}
            interet={interet}
            communeDemande={communeDemande}
            distance={distances?.get(interet.reparateur_id)}
            surConsulter={surConsulter}
          />
        ))}
      </ListeCarte>
    </Rubrique>
  )
}
