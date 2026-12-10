/**
 * Une mission sur le chantier : y aller, photographier avant, travailler, photographier après.
 *
 * Tout ce qui se fait sur place passe par la file d'envoi et s'affiche aussitôt : le
 * réparateur peut démarrer et terminer sans réseau. La file garde l'ordre (photos « avant »,
 * puis démarrage, puis photos « après », puis fin) et le back refait les contrôles en recevant.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, MapPin, Navigation, Phone } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { METIERS, URGENCES } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import {
  CLE_REPARATEUR,
  envoyerPhotosChantier,
  ETATS_MISSION,
  franchirEtape,
  type Mission,
  requeteFils,
  requeteMission,
  signalerComplement,
  signalerLitige,
} from '@/api/reparateur'
import type { Schema } from '@/api/types'
import { BoutonPhotos } from '@/composants/BoutonPhotos'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { EnvoisEnAttente } from '@/fonctionnalites/demandes/EnvoisEnAttente'
import { FilMessages } from '@/fonctionnalites/demandes/FilMessages'
import { VignettePiece } from '@/fonctionnalites/demandes/VignettePiece'
import { formaterCreneau, formaterDateHeure, formaterFcfa } from '@/lib/formats'
import { useEnvois } from '@/lib/reseau'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

import { etatAffiche, photosEnFile } from './chantier'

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
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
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
    <section className={cn('space-y-3 rounded-lg border bg-background p-4', actif && 'border-primary')}>
      <h2 className="font-semibold">{titre}</h2>
      {children}
    </section>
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
      <p className="text-sm">
        {total} photo(s){enFile > 0 && ` dont ${enFile} en attente d’envoi`}
        {manque > 0 && ` · encore ${manque} au minimum`}
      </p>
      <div className="flex flex-wrap gap-2">
        <BoutonPhotos surPhotos={(photos) => void envoyerPhotosChantier(mission, phase, photos)}>
          Prendre des photos
        </BoutonPhotos>
        <Bouton onClick={() => void franchirEtape(mission, action.etape)} disabled={manque > 0 || !!action.bloque}>
          {action.libelle}
        </Bouton>
      </div>
      {action.bloque && <p className="text-sm text-muted-foreground">{action.bloque}</p>}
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
      <Bouton variante="contour" onClick={() => setOuvert(true)}>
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
    <div className="space-y-3 rounded-md border border-dashed p-3">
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
      <div className="flex gap-2">
        <Bouton
          onClick={() => void envoyer()}
          disabled={!description.trim() || prixMainOeuvre === undefined || prixMateriaux === undefined}
        >
          Envoyer
        </Bouton>
        <Bouton variante="discret" onClick={() => setOuvert(false)}>
          Annuler
        </Bouton>
      </div>
    </div>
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
      <Bouton variante="discret" taille="petite" onClick={() => setOuvert(true)}>
        Signaler un blocage à BARA’CHAP
      </Bouton>
    )
  }
  return (
    <div className="space-y-2">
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
    </div>
  )
}

export function MissionChantier({ missionId }: { missionId: string }) {
  const { data: mission, isPending, error } = useQuery(requeteMission(missionId))
  const tousEnvois = useEnvois()
  // Le back n'ouvre le fil qu'une fois que BARA'CHAP a écrit au réparateur.
  const { data: fils = [] } = useQuery(requeteFils)

  const retour = (
    <Link
      to="/reparateur"
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> Accueil
    </Link>
  )
  if (isPending) return <p className="text-sm text-muted-foreground">Chargement…</p>
  if (!mission) {
    return (
      <div className="space-y-4">
        {retour}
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

  return (
    <article className="space-y-6">
      <header className="space-y-2">
        {retour}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold">
            {METIERS[mission.categorie]} à {COMMUNES[mission.commune]}
          </h1>
          <span className="whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs">{ETATS_MISSION[etat]}</span>
        </div>
        <p className="text-sm text-muted-foreground">
          {mission.reference} · {URGENCES[mission.urgence].libelle}
        </p>
        <p className="font-medium">{formaterCreneau(mission.creneau_debut, mission.creneau_fin)}</p>
      </header>

      {lieu && (
        <Bloc titre={lieu.entreprise_nom}>
          {lieu.adresse && (
            <p className="flex items-start gap-2 text-sm">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              {lieu.adresse}
            </p>
          )}
          {lieu.contact_nom && <p className="text-sm">Sur place : {lieu.contact_nom}</p>}
          <div className="flex flex-wrap gap-2">
            {lieu.lien_carte && (
              <a
                href={lieu.lien_carte}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground"
              >
                <Navigation className="size-4" aria-hidden /> Itinéraire
              </a>
            )}
            {lieu.contact_telephone && (
              <a
                href={`tel:${lieu.contact_telephone}`}
                className="inline-flex h-11 items-center gap-2 rounded-md border px-4 text-sm font-medium"
              >
                <Phone className="size-4" aria-hidden /> Appeler
              </a>
            )}
          </div>
        </Bloc>
      )}

      <Bloc titre="Le travail">
        {mission.description && <p className="whitespace-pre-wrap text-sm">{mission.description}</p>}
        <Grille pieces={mission.pieces} />
        <p className="text-sm">
          Votre prix : main-d’œuvre {formaterFcfa(mission.prix_main_oeuvre)} · matériaux{' '}
          {formaterFcfa(mission.prix_materiaux)}
        </p>
      </Bloc>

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
          <ul className="space-y-2 text-sm">
            {mission.complements.map((c) => (
              <li key={c.offre_id}>
                {c.description} · {formaterFcfa(c.prix_main_oeuvre + c.prix_materiaux)} ·{' '}
                <strong>{REPONSES_COMPLEMENT[c.reponse]}</strong>
              </li>
            ))}
          </ul>
        </Bloc>
      )}

      {mission.retours.length > 0 && (
        <Bloc titre="Retours sous garantie">
          <ul className="space-y-2 text-sm">
            {mission.retours.map((r) => (
              <li key={r.id}>
                <strong>{STATUTS_RETOUR[r.statut]}</strong> · {formaterCreneau(r.creneau_debut, r.creneau_fin)}
                <p className="text-muted-foreground">{r.consigne}</p>
              </li>
            ))}
          </ul>
        </Bloc>
      )}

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
