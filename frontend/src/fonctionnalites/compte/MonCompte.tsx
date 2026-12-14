/**
 * Mon compte (v5), comme les Réglages iOS : un en-tête en dégradé de la marque (grande photo,
 * nom, type de compte, jauge de confiance), puis des listes groupées à tuiles colorées : mon
 * profil, mes activités, mes badges, l'application. Sur ordinateur : l'en-tête reste à gauche.
 */
import {
  Briefcase,
  Camera,
  CheckCircle,
  DeviceMobile,
  DownloadSimple,
  IdentificationCard,
  Info,
  LockKey,
  MagnifyingGlass,
  MapPin,
  Question,
  SealCheck,
  SignOut,
  Storefront,
  UserCircle,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { type RefObject, useRef } from 'react'

import { requeteMonProfil } from '@/api/profil-prestataire'
import { STATUTS_REPARATEUR } from '@/api/reseau-reparateurs'
import type { MonCompte as Compte } from '@/api/types'
import { capacitesDuCompte, libelleDuCompte } from '@/composants/coque/navigation'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { Pastille } from '@/composants/ui/pastille'
import { proposerInstallation, useInstallation } from '@/fonctionnalites/accueil/installation'
import { formaterTelephone } from '@/lib/formats'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { useQuitter } from '@/lib/quitter'

import { type EtatBadge, etatsConfiance } from './confiance'
import { useMonCompte } from './donnees'
import { JaugeConfiance } from './JaugeConfiance'
import { PhotoProfil } from './PhotoProfil'

export function MonCompte() {
  const moi = useMonCompte()
  const refFichier = useRef<HTMLInputElement>(null)
  const { utilisateur } = moi
  const personnel = utilisateur.role === 'operateur' || utilisateur.role === 'admin'
  const profil = useQuery({ ...requeteMonProfil, enabled: Boolean(moi.est_prestataire) })
  const etats = personnel ? [] : etatsConfiance(moi, profil.data?.badges)

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-7 pb-4 lg:grid-cols-12 lg:items-start">
      <aside className="lg:sticky lg:top-8 lg:col-span-5">
        <EnTeteCompte moi={moi} etats={etats} refFichier={refFichier} />
      </aside>

      <div className="space-y-7 lg:col-span-7">
        <ListeGroupee titre="Mon profil">
          <LigneListe
            icone={UserCircle}
            teinte="bleu"
            titre="Mon profil"
            sousTitre={`${utilisateur.nom} · ${formaterTelephone(utilisateur.telephone)}`}
            lien={{ to: '/compte/profil' }}
          />
          <LigneListe
            icone={Camera}
            teinte="orange"
            titre="Photo"
            valeur={
              moi.a_photo ? <Pastille ton="succes">Ajoutée</Pastille> : <Pastille ton="attention">À ajouter</Pastille>
            }
            onClick={() => refFichier.current?.click()}
          />
          <LigneListe
            icone={LockKey}
            teinte="jaune"
            titre="Code secret"
            valeur={
              moi.a_code_secret ? <Pastille ton="succes">Actif</Pastille> : <Pastille ton="attention">À créer</Pastille>
            }
            lien={{ to: '/compte/code-secret' }}
          />
          {!personnel && <LignePosition moi={moi} />}
        </ListeGroupee>

        {!personnel && <Activites moi={moi} />}
        {!personnel && <Confiance etats={etats} onPhoto={() => refFichier.current?.click()} />}

        <Application />
      </div>
    </div>
  )
}

/** La carte en dégradé : grande photo, nom, type de compte, jauge des badges. */
function EnTeteCompte({
  moi,
  etats,
  refFichier,
}: {
  moi: Compte
  etats: EtatBadge[]
  refFichier: RefObject<HTMLInputElement | null>
}) {
  const obtenus = etats.filter((e) => e.obtenu).length
  return (
    <section className="relative overflow-hidden rounded-[28px] bg-marque px-6 pt-8 pb-6 text-center text-white shadow-rouge">
      <span aria-hidden className="absolute -top-16 -right-16 size-48 rounded-full bg-white/10" />
      <span aria-hidden className="absolute -bottom-20 -left-12 size-44 rounded-full bg-white/7" />
      <div className="relative flex flex-col items-center">
        <PhotoProfil moi={moi} refFichier={refFichier} />
        <h1 className="mt-4 text-[28px] leading-tight font-bold tracking-tight text-balance">{moi.utilisateur.nom}</h1>
        <p className="mt-2 inline-flex h-7 items-center rounded-full bg-white/20 px-3 text-[13px] font-semibold ring-1 ring-white/30 ring-inset">
          {libelleDuCompte(moi)}
        </p>
        {etats.length > 0 && <JaugeConfiance obtenus={obtenus} total={etats.length} />}
      </div>
    </section>
  )
}

function LignePosition({ moi }: { moi: Compte }) {
  if (moi.entreprise) {
    return (
      <LigneListe
        icone={MapPin}
        teinte="rouge"
        titre="Ma position"
        sousTitre={`${libelleCommune(moi.entreprise.commune)} · ${moi.entreprise.adresse}`}
        lien={{ to: '/compte/position' }}
      />
    )
  }
  if (moi.est_prestataire) {
    return (
      <LigneListe
        icone={MapPin}
        teinte="rouge"
        titre="Ma position de pro"
        sousTitre={moi.reparateur?.communes.map(libelleCommune).join(', ')}
        lien={{ to: '/reparateur/position' }}
      />
    )
  }
  return null
}

/** Les deux activités : ouvertes (vers l'espace) ou à activer. */
function Activites({ moi }: { moi: Compte }) {
  const { client, prestataire } = capacitesDuCompte(moi)
  const statut = moi.reparateur ? STATUTS_REPARATEUR[moi.reparateur.statut] : undefined
  return (
    <ListeGroupee titre="Mes activités">
      {client ? (
        <LigneListe
          icone={MagnifyingGlass}
          teinte="menthe"
          titre="Trouver des prestataires"
          valeur={<Pastille ton="succes">Activé</Pastille>}
          lien={{ to: '/client' }}
        />
      ) : (
        <LigneListe
          icone={MagnifyingGlass}
          teinte="menthe"
          titre="Trouver des prestataires"
          sousTitre="Exposez vos besoins, recevez des devis"
          valeur={<Pastille ton="marque">Activer</Pastille>}
          lien={{ to: '/compte/devenir-client' }}
        />
      )}
      {prestataire ? (
        <LigneListe
          icone={Briefcase}
          teinte="indigo"
          titre="Mes services"
          valeur={
            statut && (
              <Pastille ton={moi.reparateur?.statut === 'valide' ? 'succes' : 'attention'}>{statut.libelle}</Pastille>
            )
          }
          lien={{ to: '/reparateur' }}
        />
      ) : (
        <LigneListe
          icone={Briefcase}
          teinte="indigo"
          titre="Devenir prestataire"
          sousTitre="Proposez vos services près de chez vous"
          valeur={<Pastille ton="marque">Nouveau</Pastille>}
          lien={{ to: '/compte/devenir-prestataire' }}
        />
      )}
      {prestataire && (
        <LigneListe
          icone={IdentificationCard}
          teinte="violet"
          titre="Mon dossier"
          lien={{ to: '/reparateur/inscription' }}
        />
      )}
      {prestataire && (
        <LigneListe
          icone={Storefront}
          teinte="cyan"
          titre="Mon profil public"
          lien={{ to: '/reparateur/profil/apercu' }}
        />
      )}
    </ListeGroupee>
  )
}

function Confiance({ etats, onPhoto }: { etats: EtatBadge[]; onPhoto: () => void }) {
  const obtenus = etats.filter((e) => e.obtenu).length
  return (
    <ListeGroupee
      titre="Badges de confiance"
      action={
        <span className="text-[13px] font-semibold text-muted-foreground tabular-nums">
          {obtenus}/{etats.length}
        </span>
      }
    >
      {etats.map((etat) => {
        const commun = {
          icone: SealCheck,
          teinte: etat.obtenu ? ('vert' as const) : ('gris' as const),
          titre: etat.libelle,
          sousTitre: etat.obtenu ? undefined : (etat.action?.libelle ?? etat.detail),
        }
        if (etat.obtenu || !etat.action) {
          return (
            <LigneListe
              key={etat.badge}
              {...commun}
              valeur={
                etat.obtenu ? <CheckCircle className="size-6 text-succes" weight="fill" aria-label="Obtenu" /> : null
              }
            />
          )
        }
        const { vers } = etat.action
        return vers === 'photo' ? (
          <LigneListe key={etat.badge} {...commun} onClick={onPhoto} />
        ) : (
          <LigneListe key={etat.badge} {...commun} lien={{ to: vers }} />
        )
      })}
    </ListeGroupee>
  )
}

function Application() {
  const quitter = useQuitter()
  return (
    <ListeGroupee titre="Application">
      <LigneListe icone={Question} teinte="cyan" titre="Aide" lien={{ to: '/compte/aide' }} />
      <LigneInstallation />
      <LigneListe icone={Info} teinte="gris" titre="Version" valeur={__VERSION_APPLICATION__} />
      <LigneListe
        icone={SignOut}
        teinte="rouge"
        titre="Se déconnecter"
        destructif
        chevron={false}
        onClick={() => void quitter()}
      />
    </ListeGroupee>
  )
}

function LigneInstallation() {
  const etat = useInstallation()
  if (etat === 'installee') return null
  return etat === 'proposable' ? (
    <LigneListe
      icone={DownloadSimple}
      teinte="vert"
      titre="Installer l’app"
      sousTitre="Sur votre écran d’accueil"
      onClick={() => void proposerInstallation()}
    />
  ) : (
    <LigneListe
      icone={DeviceMobile}
      teinte="vert"
      titre="Installer l’app"
      sousTitre="Menu → « Ajouter à l’écran d’accueil »"
    />
  )
}
