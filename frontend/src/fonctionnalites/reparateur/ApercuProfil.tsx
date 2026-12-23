/**
 * « Voir mon profil comme un client » : le profil public en lecture, avec les données de
 * l'annuaire (`GET /prestataires/{id}`) ; à défaut (pas encore dans l'annuaire), les siennes.
 */
import { useQuery } from '@tanstack/react-query'
import { ChatCircleDots, Clock, Eye, Images, MapPin, Phone, SealCheck, Wrench } from '@phosphor-icons/react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { useImageProtegee } from '@/api/images'
import {
  BADGES,
  cheminPhotoPrestataire,
  type ProfilPublic,
  requeteMonProfil,
  requeteProfilPublic,
} from '@/api/profil-prestataire'
import { Avatar } from '@/composants/Avatar'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Carte } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { formaterDate } from '@/lib/formats'
import { COMMUNES } from '@/lib/validation'

import { Vignette } from './Galerie'
import { resumerHoraires } from './horaires'
import { PleineLargeur } from './PleineLargeur'

function Fiche({ profil }: { profil: ProfilPublic }) {
  const photo = useImageProtegee(profil.a_photo ? cheminPhotoPrestataire(profil.id) : null)
  const horaires = resumerHoraires(profil.horaires)
  const boutonContact =
    'flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold select-none'
  return (
    <div className="space-y-5">
      <section className="relative isolate overflow-hidden rounded-2xl bg-encre px-5 pt-6 pb-5 text-white shadow-flottant sm:px-7">
        <span
          aria-hidden
          className="pointer-events-none absolute -top-28 -right-28 -z-10 size-72 rounded-full border border-white/5 shadow-[0_0_0_2.5rem_rgb(255_255_255/0.02),0_0_0_5rem_rgb(255_255_255/0.015)]"
        />
        <div className="flex items-center gap-4">
          <Avatar nom={profil.nom} photo={photo} className="size-20 text-2xl ring-4 ring-white/10" />
          <div className="min-w-0 space-y-1.5">
            <h2 className="truncate text-xl font-semibold tracking-tight">{profil.nom}</h2>
            <p className="text-sm text-white/70">{profil.metiers.map((m) => METIERS[m]).join(' · ')}</p>
            <span
              className={
                profil.disponible
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white'
                  : 'inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/70'
              }
            >
              <span
                aria-hidden
                className={profil.disponible ? 'size-1.5 rounded-full bg-succes' : 'size-1.5 rounded-full bg-white/50'}
              />
              {profil.disponible ? 'Disponible' : 'Indisponible'}
            </span>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-sm">
          <div>
            <dt className="text-xs text-white/60">Missions réalisées</dt>
            <dd className="text-lg font-extrabold tabular-nums">{profil.nb_missions_terminees}</dd>
          </div>
          <div>
            <dt className="text-xs text-white/60">Membre depuis</dt>
            <dd className="text-lg font-extrabold">{formaterDate(profil.membre_depuis)}</dd>
          </div>
        </dl>
        {/* Aperçu : les boutons du client, inactifs ici. */}
        <div className="mt-5 flex gap-2.5" aria-hidden>
          <span className={`${boutonContact} bg-white text-encre`}>
            <Phone className="size-5" weight="fill" /> Appeler
          </span>
          <span className={`${boutonContact} bg-white/12 text-white ring-1 ring-white/15`}>
            <ChatCircleDots className="size-5" weight="fill" /> WhatsApp
          </span>
        </div>
      </section>

      {profil.badges.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 px-1" aria-label="Badges de confiance">
          {profil.badges.map((badge) => (
            <li
              key={badge}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
            >
              <SealCheck className="size-3.5 text-succes" weight="fill" aria-hidden />
              {BADGES[badge] ?? badge}
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-12 @4xl:items-start">
        <div className="space-y-5 @4xl:col-span-8">
          <Carte className="space-y-3">
            <h3 className="font-semibold">À propos</h3>
            <p className="text-[15px] leading-relaxed whitespace-pre-line text-muted-foreground">
              {profil.description || 'Pas encore de description.'}
            </p>
          </Carte>

          <Carte className="space-y-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <Images className="size-5 text-muted-foreground" weight="duotone" aria-hidden /> Réalisations
            </h3>
            {profil.realisations.length > 0 ? (
              <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {profil.realisations.map((photo) => (
                  <li key={photo.id}>
                    <Vignette prestataireId={profil.id} photo={photo} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Aucune photo pour l’instant.</p>
            )}
          </Carte>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 @4xl:col-span-4 @4xl:grid-cols-1">
          <Carte className="space-y-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <Clock className="size-5 text-muted-foreground" weight="duotone" aria-hidden /> Horaires
            </h3>
            {horaires.length > 0 ? (
              <dl className="space-y-1.5 text-sm">
                {horaires.map((ligne) => (
                  <div key={ligne.jours} className="flex justify-between gap-3">
                    <dt className="font-semibold">{ligne.jours}</dt>
                    <dd className="text-muted-foreground tabular-nums">{ligne.heures}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">Horaires non renseignés.</p>
            )}
          </Carte>
          <Carte className="space-y-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <MapPin className="size-5 text-muted-foreground" weight="duotone" aria-hidden /> Zones
            </h3>
            <p className="text-sm text-muted-foreground">{profil.communes.map((c) => COMMUNES[c]).join(', ')}</p>
            <h3 className="flex items-center gap-2 pt-2 font-semibold">
              <Wrench className="size-5 text-muted-foreground" weight="duotone" aria-hidden /> Services
            </h3>
            <ul className="flex flex-wrap gap-2">
              {profil.metiers.map((m) => (
                <li
                  key={m}
                  className="flex items-center gap-2 rounded-full bg-muted/60 py-1 pr-3 pl-1 text-sm font-semibold"
                >
                  <TuileMetier metier={m} className="size-7 rounded-full" />
                  {METIERS[m]}
                </li>
              ))}
            </ul>
          </Carte>
        </div>
      </div>
    </div>
  )
}

export function ApercuProfil() {
  const moi = useQuery(requeteMonProfil)
  const id = moi.data?.id
  const publique = useQuery({ ...requeteProfilPublic(id ?? ''), enabled: Boolean(id) })
  // Pas encore dans l'annuaire (404) : on montre ses propres données, même mise en page.
  const profil = publique.data ?? (publique.isError ? moi.data : undefined)

  return (
    <PleineLargeur className="@container space-y-6">
      <EnTetePage titre="Aperçu de mon profil" retour={{ to: '/reparateur/profil', libelle: 'Mon profil' }} />
      <p className="flex items-start gap-3 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
        <Eye className="mt-0.5 size-5 shrink-0 text-foreground" aria-hidden />
        <span>
          Voici ce que voit un client qui ouvre votre profil.
          {moi.data && !moi.data.visible_dans_annuaire && ' Il ne figurera dans l’annuaire qu’une fois validé.'}
        </span>
      </p>
      {(moi.isPending || (id && publique.isPending)) && <Chargement lignes={3} />}
      {moi.isError && <Alerte>{messageErreur(moi.error)}</Alerte>}
      {profil && <Fiche profil={profil} />}
    </PleineLargeur>
  )
}
