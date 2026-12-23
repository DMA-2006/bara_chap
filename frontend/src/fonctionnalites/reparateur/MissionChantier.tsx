/**
 * Une mission sur le chantier : y aller, photographier avant, travailler, photographier après.
 *
 * Tout ce qui se fait sur place passe par la file d'envoi et s'affiche aussitôt : le
 * réparateur peut démarrer et terminer sans réseau. La file garde l'ordre (photos « avant »,
 * puis démarrage, puis photos « après », puis fin) et le back refait les contrôles en recevant.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, NavigationArrow, Signpost as SignpostIcone, User } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import {
  CLE_REPARATEUR,
  envoyerPhotosChantier,
  franchirEtape,
  type Mission,
  requeteFils,
  requeteMission,
  signalerComplement,
  signalerLitige,
} from '@/api/reparateur'
import type { Schema } from '@/api/types'
import { BoutonPhotos } from '@/composants/BoutonPhotos'
import { EtiquettePlusCode } from '@/composants/carte/EtiquettePlusCode'
import { Itineraire } from '@/composants/carte/Itineraire'
import { PartageTrajet } from '@/fonctionnalites/suivi/PartageTrajet'
import { PastilleUrgence } from '@/composants/PastilleUrgence'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { EnvoisEnAttente } from '@/fonctionnalites/demandes/EnvoisEnAttente'
import { FilMessages } from '@/fonctionnalites/demandes/FilMessages'
import { VignettePiece } from '@/fonctionnalites/demandes/VignettePiece'
import { formaterCreneau, formaterDateHeure, formaterFcfa } from '@/lib/formats'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { useEnvois } from '@/lib/reseau'
import { cn } from '@/lib/utils'

import { etatAffiche, photosEnFile } from './chantier'
import { BoutonAppeler, PastilleEtat } from './elements'
import { pointMission } from './proximite'

const REPONSES_COMPLEMENT: Readonly<Record<Schema<'ReponseComplement'>, string>> = {
  en_attente: 'en attente de la réponse du client',
  accepte: 'accepté par le client',
  refuse: 'refusé par le client',
}

const STATUTS_RETOUR: Readonly<Record<Schema<'StatutRetour'>, string>> = {
  signale: 'Signalé',
  planifie: 'Planifié',
  realise: 'Fait',
  non_honore: 'Non honoré',
  refuse: 'Refusé',
}

function Grille({ pieces }: { pieces: Schema<'PieceResume'>[] }) {
  if (pieces.length === 0) return null
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 [&_.aspect-square]:rounded-2xl [&_.aspect-square]:border-0">
      {pieces.map((piece) => (
        <li key={piece.id}>
          <VignettePiece piece={piece} />
        </li>
      ))}
    </ul>
  )
}

function Bloc({ titre, actif, children }: { titre: string; actif?: boolean; children: ReactNode }) {
  return (
    <section className={cn('space-y-4 rounded-3xl bg-card p-5 shadow-carte sm:p-6', actif && 'ring-2 ring-primary')}>
      {actif && <p className="text-xs font-bold uppercase tracking-wide text-primary">Étape en cours</p>}
      <h2 className={cn('font-bold', actif ? 'text-xl leading-tight' : 'text-[17px]')}>{titre}</h2>
      {children}
    </section>
  )
}

/**
 * « Y aller » sans quitter l'application : itinéraire intégré (vous → client, distance, flèche
 * ou boussole), Plus Code et repère du client, bouton Appeler. Sans point GPS du client, la
 * carte montre le centre de sa commune, en zone approximative.
 */
function YAller({ mission, lieu }: { mission: Mission; lieu: NonNullable<Mission['lieu']> }) {
  const point = pointMission(mission)
  const commune = libelleCommune(mission.commune)
  const enCours = mission.etat === 'affectee' || mission.etat === 'en_cours'
  return (
    <section id="y-aller" className="scroll-mt-20 space-y-4 rounded-2xl bg-card p-4 shadow-carte sm:p-6">
      <div className="flex items-start gap-3.5">
        <TuileIcone icone={NavigationArrow} teinte="marque" taille="md" />
        <div className="min-w-0 flex-1 space-y-0.5">
          <h2 className="text-xl leading-tight font-bold">{enCours ? 'Y aller' : 'Le lieu'}</h2>
          <p className="truncate text-[15px] font-semibold">{lieu.entreprise_nom}</p>
          {lieu.contact_nom && (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <User className="size-4" aria-hidden />
              Sur place : {lieu.contact_nom}
            </p>
          )}
        </div>
        <BoutonAppeler telephone={lieu.contact_telephone} />
      </div>
      {mission.etat === 'affectee' && !mission.debut_le && <PartageTrajet missionId={mission.id} />}
      {enCours && (
        <Itineraire
          destination={point ?? CENTRES_COMMUNES[mission.commune]}
          libelle={lieu.entreprise_nom}
          approx={!point}
          rayon_m={point ? 150 : 900}
        />
      )}
      <ul className="space-y-2">
        {lieu.adresse && (
          <li className="flex items-start gap-2.5 rounded-xl bg-muted/60 px-3.5 py-3 text-[15px]">
            <SignpostIcone className="mt-0.5 size-5 shrink-0 text-primary" weight="fill" aria-hidden />
            <span>
              <span className="block text-xs font-semibold text-muted-foreground">Repère</span>
              {lieu.adresse}
            </span>
          </li>
        )}
        {point ? (
          <li>
            <EtiquettePlusCode point={point} commune={commune} />
          </li>
        ) : (
          <li className="text-sm text-muted-foreground">Position exacte non donnée : appelez le client.</li>
        )}
      </ul>
    </section>
  )
}

const ETAPES = ['Photos avant', 'Démarrer', 'Photos après', 'Terminer'] as const

/** Les quatre gestes du chantier, l'étape courante en rouge, les étapes faites cochées. */
function Progression({ courante }: { courante: number }) {
  return (
    <ol aria-label="Étapes du chantier" className="grid grid-cols-4 rounded-3xl bg-card px-2 py-4 shadow-carte">
      {ETAPES.map((libelle, index) => {
        const faite = index < courante
        const active = index === courante
        return (
          <li
            key={libelle}
            aria-current={active ? 'step' : undefined}
            className="relative flex flex-col items-center gap-1.5 text-center"
          >
            {index > 0 && (
              <span
                aria-hidden
                className={cn(
                  'absolute top-[15px] -left-1/2 h-0.5 w-full',
                  index <= courante ? 'bg-succes' : 'bg-muted',
                )}
              />
            )}
            <span
              className={cn(
                'relative z-10 flex size-8 items-center justify-center rounded-full text-sm font-bold',
                faite && 'bg-succes text-white',
                active && 'bg-primary text-primary-foreground ring-4 ring-primary/20',
                !faite && !active && 'bg-muted text-muted-foreground',
              )}
            >
              {faite ? <Check className="size-4" aria-hidden /> : index + 1}
            </span>
            <span
              className={cn(
                'text-[11px] leading-tight font-semibold sm:text-xs',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {libelle}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function EtapePhotos({
  mission,
  phase,
  recues,
  enFile,
  titre,
  consigne,
  action,
}: {
  mission: Mission
  phase: 'avant' | 'apres'
  recues: Schema<'PieceResume'>[]
  enFile: number
  titre: string
  consigne: string
  action: { libelle: string; etape: 'demarrer' | 'terminer'; bloque?: string | undefined }
}) {
  const total = recues.length + enFile
  const manque = Math.max(0, mission.photos_requises - total)
  return (
    <Bloc titre={titre} actif>
      <p className="text-sm text-muted-foreground">{consigne}</p>
      <Grille pieces={recues} />
      <p
        className={cn(
          'rounded-2xl px-4 py-3 text-sm font-semibold',
          manque > 0 ? 'bg-attention/18 text-attention-fonce' : 'bg-succes/12 text-succes-fonce',
        )}
      >
        {total} photo(s){enFile > 0 && ` dont ${enFile} en attente d’envoi`}
        {manque > 0 && ` · encore ${manque} au minimum`}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row [&>label]:h-14 [&>label]:text-base">
        <BoutonPhotos
          variante={manque > 0 ? 'principal' : 'contour'}
          surPhotos={(photos) => void envoyerPhotosChantier(mission, phase, photos)}
        >
          Prendre des photos
        </BoutonPhotos>
        <Bouton
          taille="grande"
          variante={manque > 0 ? 'contour' : 'principal'}
          className="w-full sm:w-auto"
          onClick={() => void franchirEtape(mission, action.etape)}
          disabled={manque > 0 || !!action.bloque}
        >
          {action.libelle}
        </Bouton>
      </div>
      {action.bloque && <Alerte ton="info">{action.bloque}</Alerte>}
    </Bloc>
  )
}

function TravailEnPlus({ mission }: { mission: Mission }) {
  const [ouvert, setOuvert] = useState(false)
  const [description, setDescription] = useState('')
  const [mainOeuvre, setMainOeuvre] = useState('')
  const [materiaux, setMateriaux] = useState('0')
  const montant = (saisie: string) => {
    const nombre = Number(saisie.replace(/\s/g, ''))
    return saisie.trim() !== '' && Number.isInteger(nombre) && nombre >= 0 && nombre <= 100_000_000 ? nombre : undefined
  }
  const [prixMainOeuvre, prixMateriaux] = [montant(mainOeuvre), montant(materiaux)]

  if (!ouvert) {
    return (
      <Bouton variante="contour" className="w-full sm:w-auto" onClick={() => setOuvert(true)}>
        Signaler un travail en plus
      </Bouton>
    )
  }
  const envoyer = async () => {
    await signalerComplement(mission, {
      description: description.trim(),
      prix_main_oeuvre: prixMainOeuvre!,
      prix_materiaux: prixMateriaux!,
    })
    setOuvert(false)
  }
  return (
    <Carte className="space-y-4">
      <h2 className="text-[17px] font-bold">Travail en plus à faire</h2>
      <p className="text-sm text-muted-foreground">
        La panne est différente de ce qui était prévu ? Décrivez-la et donnez votre prix. BARA’CHAP envoie un devis au
        client ; attendez sa réponse avant de faire ce travail.
      </p>
      <ZoneTexte
        libelle="Ce qu’il faut faire en plus"
        rows={3}
        maxLength={2000}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <Champ
        libelle="Main-d’œuvre en plus (F CFA)"
        inputMode="numeric"
        value={mainOeuvre}
        onChange={(e) => setMainOeuvre(e.target.value)}
      />
      <Champ
        libelle="Matériaux en plus (F CFA)"
        inputMode="numeric"
        value={materiaux}
        onChange={(e) => setMateriaux(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Bouton
          className="flex-1 sm:flex-none"
          onClick={() => void envoyer()}
          disabled={!description.trim() || prixMainOeuvre === undefined || prixMateriaux === undefined}
        >
          Envoyer
        </Bouton>
        <Bouton variante="discret" onClick={() => setOuvert(false)}>
          Annuler
        </Bouton>
      </div>
    </Carte>
  )
}

function SignalerProbleme({ missionId }: { missionId: string }) {
  const clientRequetes = useQueryClient()
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const signalement = useMutation({
    mutationFn: () => signalerLitige(missionId, motif.trim()),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: CLE_REPARATEUR }),
  })
  if (!ouvert) {
    return (
      <Bouton
        variante="discret"
        taille="petite"
        className="mx-auto flex text-destructive"
        onClick={() => setOuvert(true)}
      >
        Signaler un blocage à BARA’CHAP
      </Bouton>
    )
  }
  return (
    <Carte className="space-y-3">
      <ZoneTexte
        libelle="Que se passe-t-il ?"
        aide="Client absent, accès refusé, désaccord… Lu par BARA’CHAP seulement. La mission est suspendue."
        rows={3}
        maxLength={500}
        value={motif}
        onChange={(e) => setMotif(e.target.value)}
      />
      {signalement.isError && <Alerte>{messageErreur(signalement.error)}</Alerte>}
      <div className="flex gap-2">
        <Bouton
          variante="danger"
          taille="petite"
          onClick={() => signalement.mutate()}
          disabled={!motif.trim() || signalement.isPending}
        >
          Signaler
        </Bouton>
        <Bouton variante="discret" taille="petite" onClick={() => setOuvert(false)}>
          Annuler
        </Bouton>
      </div>
    </Carte>
  )
}

export function MissionChantier({ missionId }: { missionId: string }) {
  const { data: mission, isPending, error } = useQuery(requeteMission(missionId))
  const tousEnvois = useEnvois()
  // Le back n'ouvre le fil qu'une fois que BARA'CHAP a écrit au réparateur.
  const { data: fils = [] } = useQuery(requeteFils)

  const retour = { to: '/reparateur', libelle: 'Accueil' } as const
  if (isPending) {
    return (
      <div className="space-y-6">
        <EnTetePage titre="Mission" retour={retour} />
        <Chargement lignes={3} />
      </div>
    )
  }
  if (!mission) {
    return (
      <div className="space-y-6">
        <EnTetePage titre="Mission" retour={retour} />
        <Alerte>{messageErreur(error)}</Alerte>
      </div>
    )
  }

  const envois = tousEnvois.filter((e) => e.demande_id === mission.demande_id)
  const chantier = envois.filter((e) => e.nature === 'photo_chantier' || e.nature === 'etape')
  const messages = envois.filter((e) => e.nature === 'message')
  const etat = etatAffiche(mission, chantier)
  const complementEnAttente =
    mission.complements.some((c) => c.reponse === 'en_attente') ||
    chantier.some((e) => e.etat === 'en_attente' && e.chemin.endsWith('/complement'))
  const lieu = mission.lieu
  const assez = (recues: number, phase: 'avant' | 'apres') =>
    recues + photosEnFile(chantier, phase) >= mission.photos_requises
  const etapeCourante =
    etat === 'affectee'
      ? assez(mission.photos_avant.length, 'avant')
        ? 1
        : 0
      : etat === 'en_cours'
        ? assez(mission.photos_apres.length, 'apres')
          ? 3
          : 2
        : 4

  return (
    <article className="space-y-6">
      <EnTetePage
        retour={retour}
        etiquette={
          <div className="flex flex-wrap gap-1.5">
            <PastilleEtat etat={etat} />
            <PastilleUrgence urgence={mission.urgence} toujours />
          </div>
        }
        titre={`${METIERS[mission.categorie]} à ${libelleCommune(mission.commune)}`}
        sousTitre={
          <>
            <span className="block text-base font-bold text-foreground">
              {formaterCreneau(mission.creneau_debut, mission.creneau_fin)}
            </span>
            {mission.reference}
          </>
        }
      />

      {lieu && <YAller mission={mission} lieu={lieu} />}

      {etapeCourante < 4 && <Progression courante={etapeCourante} />}

      <EnvoisEnAttente envois={chantier} />

      {etat === 'affectee' && (
        <EtapePhotos
          mission={mission}
          phase="avant"
          recues={mission.photos_avant}
          enFile={photosEnFile(chantier, 'avant')}
          titre="1. Photos avant travaux"
          consigne={`En arrivant, photographiez la panne (${mission.photos_requises} photos au moins). Elles vous protègent en cas de désaccord.`}
          action={{ libelle: 'Démarrer les travaux', etape: 'demarrer' }}
        />
      )}

      {etat === 'en_cours' && (
        <>
          <EtapePhotos
            mission={mission}
            phase="apres"
            recues={mission.photos_apres}
            enFile={photosEnFile(chantier, 'apres')}
            titre="2. Photos après travaux"
            consigne={`Le travail fini, photographiez le résultat (${mission.photos_requises} photos au moins). Le client valide sur ces photos.`}
            action={{
              libelle: 'Terminer la mission',
              etape: 'terminer',
              bloque: complementEnAttente ? 'Un travail en plus attend la réponse du client.' : undefined,
            }}
          />
          {!complementEnAttente && <TravailEnPlus mission={mission} />}
        </>
      )}

      {(etat === 'preuves_envoyees' || etat === 'validee') && (
        <Alerte ton="info">
          {etat === 'validee'
            ? `Travail validé${mission.validee_le ? ` le ${formaterDateHeure(mission.validee_le)}` : ''}.${
                mission.fin_garantie_le ? ` Garantie jusqu’au ${formaterDateHeure(mission.fin_garantie_le)}.` : ''
              }`
            : 'Mission terminée. Le client vérifie vos photos et valide le travail.'}
        </Alerte>
      )}
      {etat === 'en_litige' && <Alerte>Mission suspendue : BARA’CHAP examine le problème et vous appellera.</Alerte>}
      {etat === 'annulee' && <Alerte>Cette mission vous a été retirée.</Alerte>}

      {etat !== 'affectee' &&
        etat !== 'en_cours' &&
        (mission.photos_avant.length > 0 || mission.photos_apres.length > 0) && (
          <Bloc titre="Vos photos">
            <Grille pieces={[...mission.photos_avant, ...mission.photos_apres]} />
          </Bloc>
        )}

      {mission.complements.length > 0 && (
        <Bloc titre="Travail en plus">
          <ul className="divide-y text-sm">
            {mission.complements.map((c) => (
              <li key={c.offre_id} className="py-2 first:pt-0 last:pb-0">
                {c.description} · {formaterFcfa(c.prix_main_oeuvre + c.prix_materiaux)} ·{' '}
                <strong>{REPONSES_COMPLEMENT[c.reponse]}</strong>
              </li>
            ))}
          </ul>
        </Bloc>
      )}

      {mission.retours.length > 0 && (
        <Bloc titre="Retours sous garantie">
          <ul className="divide-y text-sm">
            {mission.retours.map((r) => (
              <li key={r.id} className="py-2 first:pt-0 last:pb-0">
                <strong>{STATUTS_RETOUR[r.statut]}</strong> · {formaterCreneau(r.creneau_debut, r.creneau_fin)}
                <p className="text-muted-foreground">{r.consigne}</p>
              </li>
            ))}
          </ul>
        </Bloc>
      )}

      <Bloc titre="Le travail">
        {mission.description && <p className="whitespace-pre-wrap text-sm">{mission.description}</p>}
        <Grille pieces={mission.pieces} />
        <div className="space-y-2">
          <p className="text-sm font-semibold">Votre prix</p>
          <div className="grid grid-cols-2 gap-2">
            <p className="rounded-2xl bg-muted/60 px-4 py-3">
              <span className="block text-xs text-muted-foreground">Main-d’œuvre</span>
              <span className="font-extrabold tabular-nums">{formaterFcfa(mission.prix_main_oeuvre)}</span>
            </p>
            <p className="rounded-2xl bg-muted/60 px-4 py-3">
              <span className="block text-xs text-muted-foreground">Matériaux</span>
              <span className="font-extrabold tabular-nums">{formaterFcfa(mission.prix_materiaux)}</span>
            </p>
          </div>
        </div>
      </Bloc>

      {['affectee', 'en_cours', 'preuves_envoyees', 'validee'].includes(etat) && (
        <Bloc titre="Reçus de matériaux">
          <p className="text-sm text-muted-foreground">Photographiez vos reçus pour être remboursé des matériaux.</p>
          <Grille pieces={mission.justificatifs} />
          <BoutonPhotos surPhotos={(photos) => void envoyerPhotosChantier(mission, 'justificatif', photos)}>
            Photographier un reçu
          </BoutonPhotos>
        </Bloc>
      )}

      {fils.some((fil) => fil.demande_id === mission.demande_id) && (
        <FilMessages demandeId={mission.demande_id} envois={messages} titre="Messages avec BARA’CHAP" />
      )}

      {['affectee', 'en_cours', 'preuves_envoyees'].includes(etat) && <SignalerProbleme missionId={mission.id} />}
    </article>
  )
}
