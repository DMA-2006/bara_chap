/**
 * Mon compte (v6), comme les Réglages iOS et Wave : un en-tête en dégradé de la marque (photo,
 * nom, type de compte, jauge de confiance), des raccourcis ronds vers l'essentiel de l'activité,
 * puis des listes groupées courtes : profil, sécurité, activités, ce qu'il reste pour la
 * confiance, l'application, et la déconnexion à part. Sur ordinateur : l'en-tête reste à gauche.
 */
import {
  Briefcase,
  Camera,
  ChatCircleDots,
  ClipboardText,
  Crosshair,
  DeviceMobile,
  DownloadSimple,
  EnvelopeSimple,
  type Icon,
  IdentificationCard,
  Info,
  LockKey,
  MagnifyingGlass,
  MapPin,
  Plus,
  Question,
  SealCheck,
  SignOut,
  Storefront,
  Toolbox,
  UserCircle,
  Wallet,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Link, type LinkProps } from '@tanstack/react-router'
import { type RefObject, useRef } from 'react'

import { requeteMonProfil } from '@/api/profil-prestataire'
import { STATUTS_REPARATEUR } from '@/api/reseau-reparateurs'
import type { MonCompte as Compte } from '@/api/types'
import { capacitesDuCompte, libelleDuCompte } from '@/composants/coque/navigation'
import { TuileIcone } from '@/composants/TuileIcone'
import type { Teinte } from '@/composants/teintes'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { Pastille } from '@/composants/ui/pastille'
import { proposerInstallation, useInstallation } from '@/fonctionnalites/accueil/installation'
import { formaterTelephone } from '@/lib/formats'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { useQuitter } from '@/lib/quitter'

import { type EtatBadge, etatsConfiance } from './confiance'
import { LigneDeconnexionPartout } from './DeconnexionPartout'
import { useMonCompte } from './donnees'
import { JaugeConfiance } from './JaugeConfiance'
import { LigneMotDePasse } from './MotDePasse'
import { PhotoProfil } from './PhotoProfil'

export function MonCompte() {
  const moi = useMonCompte()
  const refFichier = useRef<HTMLInputElement>(null)
  const { utilisateur } = moi
  const personnel = utilisateur.role === 'operateur' || utilisateur.role === 'admin'
  const profil = useQuery({ ...requeteMonProfil, enabled: Boolean(moi.est_prestataire) })
  const etats = personnel ? [] : etatsConfiance(moi, profil.data?.badges)
  const ouvrirPhoto = () => refFichier.current?.click()

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 pb-4 lg:grid-cols-12 lg:items-start lg:gap-8">
      <aside className="space-y-5 lg:sticky lg:top-8 lg:col-span-5">
        <EnTeteCompte moi={moi} etats={etats} refFichier={refFichier} />
        {!personnel && <Raccourcis moi={moi} />}
      </aside>

      <div className="space-y-6 lg:col-span-7">
        <ListeGroupee titre="Profil">
          <LigneListe
            icone={UserCircle}
            teinte="bleu"
            titre="Nom et téléphone"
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
            onClick={ouvrirPhoto}
          />
          {!personnel && <LignePosition moi={moi} />}
        </ListeGroupee>

        <ListeGroupee titre="Sécurité">
          <LigneListe
            icone={LockKey}
            teinte="jaune"
            titre="Code secret"
            valeur={
              moi.a_code_secret ? <Pastille ton="succes">Actif</Pastille> : <Pastille ton="attention">À créer</Pastille>
            }
            lien={{ to: '/compte/code-secret' }}
          />
          <LigneMotDePasse />
          <LigneListe icone={EnvelopeSimple} teinte="indigo" titre="E-mail" sousTitre={utilisateur.email} />
          <LigneDeconnexionPartout />
        </ListeGroupee>

        {!personnel && <Activites moi={moi} />}
        {!personnel && <Confiance etats={etats} onPhoto={ouvrirPhoto} />}

        <Application />
        <Deconnexion />
      </div>
    </div>
  )
}

/** La carte en dégradé : photo, nom, type de compte, jauge des badges. */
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
    <section className="relative overflow-hidden rounded-[28px] bg-marque px-5 pt-6 pb-5 text-white shadow-rouge lg:px-6 lg:pt-7">
      <span aria-hidden className="absolute -top-16 -right-16 size-48 rounded-full bg-white/10" />
      <span aria-hidden className="absolute -bottom-20 -left-12 size-44 rounded-full bg-white/7" />
      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-4">
        <PhotoProfil moi={moi} refFichier={refFichier} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] leading-tight font-bold tracking-tight text-balance lg:text-[28px]">
            {moi.utilisateur.nom}
          </h1>
          <p className="mt-1.5 inline-flex min-h-7 items-center rounded-[14px] bg-white/20 px-3 py-0.5 text-[13px] font-semibold ring-1 ring-white/30 ring-inset">
            {libelleDuCompte(moi)}
          </p>
        </div>
      </div>
      {etats.length > 0 && <JaugeConfiance obtenus={obtenus} total={etats.length} />}
    </section>
  )
}

type Raccourci = { icone: Icon; teinte: Teinte; libelle: string; lien: LinkProps }

function raccourcisDuCompte(moi: Compte): Raccourci[] {
  const { client, prestataire } = capacitesDuCompte(moi)
  const liste: Raccourci[] = []
  if (client) {
    liste.push(
      { icone: Plus, teinte: 'marque', libelle: 'Exposer', lien: { to: '/client/demandes/nouvelle' } },
      { icone: ClipboardText, teinte: 'bleu', libelle: 'Demandes', lien: { to: '/client/demandes' } },
      { icone: Crosshair, teinte: 'menthe', libelle: 'Radar', lien: { to: '/client/prestataires/radar', search: {} } },
    )
  }
  if (prestataire) {
    liste.push(
      { icone: Toolbox, teinte: 'indigo', libelle: 'Missions', lien: { to: '/reparateur/missions' } },
      { icone: ChatCircleDots, teinte: 'cyan', libelle: 'Messages', lien: { to: '/reparateur/messages' } },
      { icone: Wallet, teinte: 'vert', libelle: 'Paiements', lien: { to: '/reparateur/paiements' } },
    )
  }
  liste.push({ icone: Question, teinte: 'orange', libelle: 'Aide', lien: { to: '/compte/aide' } })
  // Quatre ronds au plus, comme une rangée d'actions Wave.
  return liste.length > 4 ? [...liste.slice(0, 2), ...liste.slice(3, 5)] : liste
}

/** Une rangée de raccourcis ronds vers ce qu'on fait le plus souvent. */
function Raccourcis({ moi }: { moi: Compte }) {
  const raccourcis = raccourcisDuCompte(moi)
  return (
    <nav aria-label="Raccourcis" className="rounded-[22px] bg-card px-2 py-4 shadow-carte">
      <ul className="grid grid-cols-4">
        {raccourcis.map(({ icone, teinte, libelle, lien }) => (
          <li key={libelle} className="flex justify-center">
            <Link
              {...lien}
              className="group flex min-w-16 flex-col items-center gap-1.5 rounded-2xl px-1 py-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <TuileIcone
                icone={icone}
                teinte={teinte}
                taille="md"
                className="rounded-full transition-transform duration-150 group-hover:-translate-y-0.5 group-active:scale-90"
              />
              <span className="text-[12.5px] font-semibold">{libelle}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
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
          titre="Client"
          sousTitre="Trouver des pros"
          valeur={<Pastille ton="succes">Activé</Pastille>}
          lien={{ to: '/client' }}
        />
      ) : (
        <LigneListe
          icone={MagnifyingGlass}
          teinte="menthe"
          titre="Devenir client"
          sousTitre="Exposez vos besoins, recevez des devis"
          valeur={<Pastille ton="marque">Activer</Pastille>}
          lien={{ to: '/compte/devenir-client' }}
        />
      )}
      {prestataire ? (
        <LigneListe
          icone={Briefcase}
          teinte="indigo"
          titre="Prestataire"
          sousTitre="Mes services"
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

/** Seulement ce qu'il reste à faire : la jauge de l'en-tête montre déjà le reste. */
function Confiance({ etats, onPhoto }: { etats: EtatBadge[]; onPhoto: () => void }) {
  const manquants = etats.filter((etat) => !etat.obtenu)
  if (manquants.length === 0) return null
  return (
    <ListeGroupee
      titre="Gagner la confiance"
      action={
        <span className="text-[13px] font-semibold text-muted-foreground tabular-nums">
          {etats.length - manquants.length}/{etats.length}
        </span>
      }
    >
      {manquants.map((etat) => {
        const commun = {
          icone: SealCheck,
          teinte: 'gris' as const,
          titre: etat.libelle,
          sousTitre: etat.action?.libelle ?? etat.detail,
        }
        if (!etat.action) return <LigneListe key={etat.badge} {...commun} />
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
  return (
    <ListeGroupee titre="Application">
      <LigneListe icone={Question} teinte="cyan" titre="Aide" lien={{ to: '/compte/aide' }} />
      <LigneInstallation />
      <LigneListe icone={Info} teinte="gris" titre="Version" valeur={__VERSION_APPLICATION__} />
    </ListeGroupee>
  )
}

/** À part, comme dans les Réglages : on ne la touche pas par erreur. */
function Deconnexion() {
  const quitter = useQuitter()
  return (
    <ListeGroupee>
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
