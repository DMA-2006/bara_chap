/**
 * Ce que les clients voient du prestataire dans l'annuaire : badges de confiance, description,
 * disponibilité, horaires, missions réalisées, galerie de réalisations (images lues avec le jeton).
 */
import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, Clock, type Icon, Medal, SealCheck } from '@phosphor-icons/react'

import { messageErreur } from '@/api/erreurs'
import { useImageProtegee } from '@/api/images'
import {
  BADGES_CONFIANCE,
  cheminRealisation,
  horairesParJour,
  type ProfilPrestataire,
  requeteProfilPrestataire,
} from '@/api/reseau-reparateurs'
import type { Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Carte, Rubrique } from '@/composants/ui/carte'
import { Chargement } from '@/composants/ui/etat'
import { cn } from '@/lib/utils'

const dateMois = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric', timeZone: 'Africa/Abidjan' })

export function BadgesConfiance({ badges }: { badges: readonly string[] }) {
  if (badges.length === 0) return <p className="text-sm text-muted-foreground">Aucun badge de confiance.</p>
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Badges de confiance">
      {badges.map((badge) => (
        <li
          key={badge}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold',
            badge === 'valide' ? 'bg-succes/12 text-succes-fonce' : 'bg-info/12 text-info-fonce',
          )}
        >
          <SealCheck
            className={cn('size-4', badge === 'valide' ? 'text-succes' : 'text-info')}
            weight="fill"
            aria-hidden
          />
          {BADGES_CONFIANCE[badge] ?? badge}
        </li>
      ))}
    </ul>
  )
}

function Realisation({
  prestataireId,
  photo,
}: {
  prestataireId: string
  photo: ProfilPrestataire['realisations'][number]
}) {
  const adresse = useImageProtegee(cheminRealisation(prestataireId, photo.id))
  const legende = photo.legende ?? 'Réalisation'
  return (
    <figure className="space-y-1.5">
      <div className="aspect-square overflow-hidden rounded-xl bg-muted">
        {adresse ? (
          <a href={adresse} target="_blank" rel="noreferrer" aria-label={`Agrandir : ${legende}`}>
            <img
              src={adresse}
              alt={legende}
              className="size-full object-cover transition-transform duration-200 hover:scale-105"
            />
          </a>
        ) : (
          <div className="size-full animate-pulse" />
        )}
      </div>
      {photo.legende && <figcaption className="line-clamp-2 text-xs text-muted-foreground">{photo.legende}</figcaption>}
    </figure>
  )
}

function Chiffre({ icone, teinte, valeur, libelle }: { icone: Icon; teinte: Teinte; valeur: string; libelle: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3">
      <TuileIcone icone={icone} teinte={teinte} />
      <div className="min-w-0">
        <p className="font-semibold tabular-nums">{valeur}</p>
        <p className="text-xs text-muted-foreground">{libelle}</p>
      </div>
    </div>
  )
}

export function ProfilPublic({ prestataireId }: { prestataireId: string }) {
  const { data: profil, error, isPending } = useQuery(requeteProfilPrestataire(prestataireId))
  if (isPending) return <Chargement lignes={2} />
  if (!profil) return <Alerte ton="info">Profil public indisponible : {messageErreur(error)}</Alerte>

  const jours = horairesParJour(profil.horaires)
  return (
    <Rubrique titre="Profil public">
      <Carte className="space-y-6">
        <BadgesConfiance badges={profil.badges} />

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Ce qu’il propose</h3>
          {profil.description ? (
            <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{profil.description}</p>
          ) : (
            <p className="text-sm text-muted-foreground">Pas encore de description.</p>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <Chiffre
            icone={Clock}
            teinte={profil.disponible ? 'vert' : 'gris'}
            valeur={profil.disponible ? 'Disponible' : 'Indisponible'}
            libelle="Pour de nouvelles missions"
          />
          <Chiffre
            icone={Medal}
            teinte="orange"
            valeur={String(profil.nb_missions_terminees)}
            libelle="Missions réalisées"
          />
          <Chiffre
            icone={CalendarCheck}
            teinte="bleu"
            valeur={dateMois.format(new Date(profil.membre_depuis))}
            libelle="Membre depuis"
          />
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Horaires</h3>
          {jours.length > 0 ? (
            <dl className="divide-y rounded-xl ring-1 ring-border">
              {jours.map((j) => (
                <div key={j.jour} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                  <dt className="font-medium">{j.libelle}</dt>
                  <dd className="text-right text-muted-foreground tabular-nums">{j.plages.join(', ')}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Horaires non renseignés.</p>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">
            Réalisations{' '}
            <span className="font-normal text-muted-foreground tabular-nums">({profil.realisations.length}/12)</span>
          </h3>
          {profil.realisations.length > 0 ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {profil.realisations.map((photo) => (
                <li key={photo.id}>
                  <Realisation prestataireId={profil.id} photo={photo} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucune photo de réalisation.</p>
          )}
        </div>
      </Carte>
    </Rubrique>
  )
}
