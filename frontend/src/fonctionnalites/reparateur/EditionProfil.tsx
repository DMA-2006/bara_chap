/**
 * « Mon profil public » : ce que les clients voient dans l'annuaire. Description, services,
 * zones et horaires s'enregistrent ensemble ; la disponibilité et la galerie, tout de suite.
 * La photo de profil se change dans « Mon compte ».
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Camera, CaretRight, CheckCircle, DeviceMobile, Eye, MapPin, SealCheck } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'

import { METIERS, type Metier } from '@/api/demandes'
import { ErreurApi, messageErreur } from '@/api/erreurs'
import { useImageProtegee } from '@/api/images'
import {
  BADGES,
  cheminPhotoPrestataire,
  DESCRIPTION_MAX,
  modifierProfil,
  type MonProfilPrestataire,
  requeteMonProfil,
} from '@/api/profil-prestataire'
import type { Commune, MonCompte } from '@/api/types'
import { Avatar } from '@/composants/Avatar'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Cases } from '@/composants/ui/cases'
import { Carte } from '@/composants/ui/carte'
import { Chargement } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { Pastille } from '@/composants/ui/pastille'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { MOYENS_PAIEMENT } from '@/api/paiements'
import { formaterTelephone } from '@/lib/formats'
import { COMMUNES, COMMUNES_ABIDJAN } from '@/lib/validation'

import { Disponibilite } from './Disponibilite'
import { EditeurHoraires } from './EditeurHoraires'
import { Galerie } from './Galerie'
import { PleineLargeur } from './PleineLargeur'
import { joursInvalides, plusieursPlages, versPlages, versSemaine } from './horaires'

const ABIDJAN = new Set<Commune>(COMMUNES_ABIDJAN)
// Sous le titre « Abidjan », « Abidjan · Cocody » devient « Cocody ».
const COMMUNES_D_ABIDJAN = Object.fromEntries(
  COMMUNES_ABIDJAN.map((c) => [c, COMMUNES[c].replace(/^Abidjan · /, '')]),
) as Record<Commune, string>
const COMMUNES_INTERIEUR = Object.fromEntries(
  (Object.entries(COMMUNES) as [Commune, string][]).filter(([c]) => !ABIDJAN.has(c)),
) as Record<Commune, string>

/** Un prestataire vérifié peut retirer des services, pas en ajouter sans nouvel examen. */
const SERVICES_FIGES = new Set(['valide', 'a_examiner', 'suspendu'])

function Section({ titre, aide, children }: { titre: string; aide?: string; children: ReactNode }) {
  return (
    <Carte className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-[19px] font-bold tracking-tight">{titre}</h2>
        {aide && <p className="text-sm text-muted-foreground">{aide}</p>}
      </div>
      {children}
    </Carte>
  )
}

function CarteIdentite({ profil, moi }: { profil: MonProfilPrestataire; moi: MonCompte }) {
  const photo = useImageProtegee(profil.a_photo ? cheminPhotoPrestataire(profil.id) : moi.photo_url)
  return (
    <Carte className="space-y-5">
      <div className="flex items-center gap-4">
        <Avatar nom={profil.nom} photo={photo} className="size-20 text-2xl" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate text-xl font-bold tracking-tight">{profil.nom}</p>
          <p className="text-sm text-muted-foreground">{formaterTelephone(profil.telephone)}</p>
          <Link
            to="/compte"
            className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-primary hover:opacity-80"
          >
            <Camera className="size-4" aria-hidden />
            {profil.a_photo ? 'Changer ma photo' : 'Ajouter une photo'}
          </Link>
        </div>
      </div>
      {profil.badges.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Badges de confiance">
          {profil.badges.map((badge) => (
            <li key={badge}>
              <Pastille ton="succes" icone={SealCheck}>
                {BADGES[badge] ?? badge}
              </Pastille>
            </li>
          ))}
        </ul>
      )}
    </Carte>
  )
}

function FormulaireProfil({ profil }: { profil: MonProfilPrestataire }) {
  const clientRequetes = useQueryClient()
  const [description, setDescription] = useState(profil.description ?? '')
  const [metiers, setMetiers] = useState<Metier[]>(profil.metiers)
  const [communes, setCommunes] = useState<Commune[]>(profil.communes)
  const [semaine, setSemaine] = useState(() => versSemaine(profil.horaires))
  const [enregistre, setEnregistre] = useState(false)
  const servicesFiges = SERVICES_FIGES.has(profil.statut)
  const optionsMetiers = servicesFiges
    ? (Object.fromEntries(profil.metiers.map((m) => [m, METIERS[m]])) as Record<Metier, string>)
    : METIERS
  const communesInterieur = communes.filter((c) => !ABIDJAN.has(c))

  const enregistrement = useMutation({
    mutationFn: () =>
      modifierProfil({
        description: description.trim() || null,
        metiers,
        communes,
        horaires: versPlages(semaine),
      }),
    onSuccess: (profilAJour) => {
      clientRequetes.setQueryData(requeteMonProfil.queryKey, profilAJour)
      setEnregistre(true)
    },
  })

  const modifier =
    <T,>(changer: (valeur: T) => void) =>
    (valeur: T) => {
      setEnregistre(false)
      changer(valeur)
    }

  const horairesInvalides = joursInvalides(semaine).length > 0
  const trop = description.length > DESCRIPTION_MAX
  const erreurChamps = enregistrement.error instanceof ErreurApi ? enregistrement.error.champs : {}
  const valide = metiers.length > 0 && communes.length > 0 && !horairesInvalides && !trop

  return (
    <div className="space-y-5">
      <Section
        titre="Présentation"
        aide="En quelques phrases : ce que vous faites, depuis quand, ce qui vous distingue."
      >
        <ZoneTexte
          libelle="Description"
          value={description}
          onChange={(e) => modifier(setDescription)(e.target.value)}
          rows={5}
          placeholder="Ex. Plombier depuis 12 ans : fuites, chauffe-eau, WC. Intervention rapide et travail propre."
          erreur={trop ? `${DESCRIPTION_MAX} caractères au plus` : erreurChamps.description}
          aide={`${description.length}/${DESCRIPTION_MAX}`}
        />
      </Section>

      <Section
        titre="Services"
        aide={
          servicesFiges
            ? 'Vous pouvez retirer un service. Pour en ajouter un, contactez BARA’CHAP : il doit être vérifié.'
            : 'Les services que vous proposez.'
        }
      >
        <Cases
          libelle="Mes services"
          options={optionsMetiers}
          valeurs={metiers}
          surChangement={modifier(setMetiers)}
          erreur={metiers.length === 0 ? 'Gardez au moins un service' : undefined}
        />
      </Section>

      <Section titre="Zones d’intervention" aide="Vous recevez les besoins publiés dans ces communes.">
        <Cases
          libelle="Abidjan"
          options={COMMUNES_D_ABIDJAN}
          valeurs={communes.filter((c) => ABIDJAN.has(c))}
          surChangement={(choisies) => modifier(setCommunes)([...choisies, ...communesInterieur])}
        />
        <details className="group rounded-2xl bg-muted/40 px-4 py-3" open={communesInterieur.length > 0}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
            Villes de l’intérieur
            {communesInterieur.length > 0 && (
              <span className="text-muted-foreground">{communesInterieur.length} choisie(s)</span>
            )}
            <CaretRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
          </summary>
          <div className="pt-2 pb-1">
            <Cases
              libelle="Intérieur du pays"
              options={COMMUNES_INTERIEUR}
              valeurs={communesInterieur}
              surChangement={(choisies) =>
                modifier(setCommunes)([...communes.filter((c) => ABIDJAN.has(c)), ...choisies])
              }
            />
          </div>
        </details>
        {communes.length === 0 && (
          <p className="text-[13px] font-medium text-destructive">Choisissez au moins une zone</p>
        )}
      </Section>

      <Section titre="Horaires" aide="Les jours et heures où les clients peuvent vous joindre.">
        {plusieursPlages(profil.horaires) && (
          <Alerte ton="info">
            Certains jours avaient deux plages : elles sont réunies en une seule, du premier début à la dernière fin.
          </Alerte>
        )}
        <EditeurHoraires semaine={semaine} surChangement={modifier(setSemaine)} />
      </Section>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-10 lg:bottom-4">
        <div className="space-y-3 rounded-2xl bg-card/95 p-3 shadow-flottant backdrop-blur">
          {enregistrement.isError && <Alerte>{messageErreur(enregistrement.error)}</Alerte>}
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 pl-2 text-sm text-muted-foreground" aria-live="polite">
              {enregistre ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-succes">
                  <CheckCircle className="size-4" weight="fill" aria-hidden /> Profil enregistré
                </span>
              ) : (
                'Pensez à enregistrer vos changements.'
              )}
            </p>
            <Bouton onClick={() => enregistrement.mutate()} disabled={!valide || enregistrement.isPending}>
              {enregistrement.isPending ? 'Enregistrement…' : 'Enregistrer'}
            </Bouton>
          </div>
        </div>
      </div>
    </div>
  )
}

export function EditionProfil({ moi }: { moi: MonCompte }) {
  const { data: profil, isPending, error } = useQuery(requeteMonProfil)
  return (
    <PleineLargeur className="@container space-y-6">
      <GrandTitre
        titre="Mon profil"
        sousTitre="Ce que les clients voient quand ils vous cherchent."
        retour={{ to: '/reparateur', libelle: 'Accueil' }}
      />
      {isPending && <Chargement lignes={4} />}
      {!profil && error && <Alerte>{messageErreur(error)}</Alerte>}
      {profil && (
        <>
          {!profil.visible_dans_annuaire && (
            <Alerte ton="info">
              Votre profil n’est pas encore dans l’annuaire : il y apparaîtra une fois votre dossier validé par
              BARA’CHAP. Préparez-le dès maintenant.
            </Alerte>
          )}
          <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @4xl:items-start">
            <div className="space-y-5 @4xl:sticky @4xl:top-6 @4xl:order-2">
              <CarteIdentite profil={profil} moi={moi} />
              <Disponibilite />
              <ListeGroupee>
                <LigneListe
                  icone={Eye}
                  teinte="indigo"
                  titre="Voir mon profil comme un client"
                  lien={{ to: '/reparateur/profil/apercu' }}
                />
                <LigneListe
                  icone={MapPin}
                  teinte="rouge"
                  titre="Ma position de travail"
                  sousTitre="Les clients proches vous trouvent en premier"
                  valeur={profil.position ? profil.position.libelle : <Pastille ton="attention">À placer</Pastille>}
                  lien={{ to: '/reparateur/position' }}
                />
                <LigneListe
                  icone={DeviceMobile}
                  teinte="vert"
                  titre="Mes paiements"
                  sousTitre={
                    moi.reparateur?.moyen_paiement
                      ? `Sur ${MOYENS_PAIEMENT[moi.reparateur.moyen_paiement]}`
                      : 'Choisir où recevoir vos gains'
                  }
                  valeur={moi.reparateur?.numero_paiement ? formaterTelephone(moi.reparateur.numero_paiement) : '—'}
                  lien={{ to: '/reparateur/numero-paiement' }}
                />
              </ListeGroupee>
              <Section titre="Mes réalisations">
                <Galerie prestataireId={profil.id} photos={profil.realisations} />
              </Section>
            </div>
            <div className="@4xl:order-1">
              <FormulaireProfil profil={profil} />
            </div>
          </div>
        </>
      )}
    </PleineLargeur>
  )
}
