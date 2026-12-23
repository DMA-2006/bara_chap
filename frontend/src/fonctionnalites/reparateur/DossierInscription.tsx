/**
 * Le dossier d'inscription du réparateur, jusqu'à sa validation par BARA'CHAP.
 *
 * Photo, pièce d'identité et preuves passent par la file d'envoi : on peut les prendre sans
 * réseau. Le dossier ne s'envoie pour examen qu'une fois tout reçu par le serveur.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  Check,
  CheckCircle,
  CircleDashed,
  ClipboardText,
  Hourglass,
  type Icon,
  SealCheck,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { requeteMoi } from '@/api/moi'
import {
  ajouterPreuve,
  type Candidature,
  CLE_REPARATEUR,
  corrigerDossier,
  envoyerDocument,
  envoyerDossier,
  requeteCandidature,
  retirerPreuve,
  type TypePreuve,
  TYPES_PREUVE,
} from '@/api/reparateur'
import { BoutonPhotos } from '@/composants/BoutonPhotos'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Cases } from '@/composants/ui/cases'
import { Carte } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { EnvoisEnAttente } from '@/fonctionnalites/demandes/EnvoisEnAttente'
import { formaterDateHeure } from '@/lib/formats'
import { useEnvois } from '@/lib/reseau'
import { cn } from '@/lib/utils'
import { COMMUNES, normaliserTelephone } from '@/lib/validation'

const PREUVES_MAX = 8

function Etape({ fait, titre, children }: { fait: boolean; titre: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-3xl bg-card p-5 shadow-carte sm:p-6">
      <h2 className="flex items-center gap-3 text-[17px] font-bold">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-2xl',
            fait ? 'bg-succes/12 text-succes-fonce' : 'bg-muted text-muted-foreground',
          )}
        >
          {fait ? (
            <CheckCircle className="size-5" aria-label="Fait" />
          ) : (
            <CircleDashed className="size-5" aria-label="À faire" />
          )}
        </span>
        {titre}
      </h2>
      {children}
    </section>
  )
}

const TONS_BANDEAU = {
  attente: { classes: 'bg-attention/18 text-attention-fonce', tuile: 'bg-attention text-white', Icone: ClipboardText },
  examen: { classes: 'bg-info/12 text-info-fonce', tuile: 'bg-info text-white', Icone: Hourglass },
  valide: { classes: 'bg-succes/12 text-succes-fonce', tuile: 'bg-succes text-white', Icone: SealCheck },
  refuse: { classes: 'bg-red-50 text-red-950', tuile: 'bg-red-500 text-white', Icone: WarningCircle },
} as const satisfies Record<string, { classes: string; tuile: string; Icone: Icon }>

/** L'état du dossier, en tête d'écran, en couleur. */
function Bandeau({ ton, titre, children }: { ton: keyof typeof TONS_BANDEAU; titre: string; children: ReactNode }) {
  const { classes, tuile, Icone } = TONS_BANDEAU[ton]
  return (
    <div className={cn('flex items-start gap-3.5 rounded-3xl p-4 sm:p-5', classes)}>
      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl', tuile)}>
        <Icone className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 space-y-1 text-sm leading-relaxed">
        <p className="text-base font-bold">{titre}</p>
        {children}
      </div>
    </div>
  )
}

/** Les pièces du dossier d'un coup d'œil, cochées en vert quand elles sont là. */
function ListePieces({ pieces }: { pieces: readonly { libelle: string; fait: boolean }[] }) {
  const faites = pieces.filter((p) => p.fait).length
  return (
    <Carte className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold">Pièces du dossier</p>
        <span className="text-sm font-semibold text-muted-foreground tabular-nums">
          {faites}/{pieces.length}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-succes transition-all"
          style={{ width: `${(faites / pieces.length) * 100}%` }}
        />
      </div>
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {pieces.map(({ libelle, fait }) => (
          <li key={libelle} className="flex items-center gap-2.5 text-sm font-semibold">
            <span
              aria-hidden
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full',
                fait ? 'bg-succes text-white' : 'border-2 border-dashed border-muted-foreground/40',
              )}
            >
              {fait && <Check className="size-3.5" weight="bold" />}
            </span>
            <span className={cn(!fait && 'text-muted-foreground')}>{libelle}</span>
          </li>
        ))}
      </ul>
    </Carte>
  )
}

function useRelire() {
  const clientRequetes = useQueryClient()
  return () =>
    Promise.all([
      clientRequetes.invalidateQueries({ queryKey: CLE_REPARATEUR }),
      clientRequetes.invalidateQueries({ queryKey: requeteMoi.queryKey }),
    ])
}

function Preuves({ dossier, enAttente }: { dossier: Candidature; enAttente: number }) {
  const relire = useRelire()
  const [type, setType] = useState<TypePreuve>('realisation')
  const retrait = useMutation({ mutationFn: retirerPreuve, onSuccess: relire })
  const places = PREUVES_MAX - dossier.preuves.length - enAttente

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Photo d’un diplôme, d’une attestation d’un ancien patron, ou d’un travail que vous avez fait.
      </p>
      {dossier.preuves.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-2xl bg-muted/50 text-sm">
          {dossier.preuves.map((preuve) => (
            <li key={preuve.id} className="flex items-center gap-2 py-2 pr-2 pl-4">
              <span className="flex-1">
                {TYPES_PREUVE[preuve.type]} · {formaterDateHeure(preuve.cree_le)}
              </span>
              <Bouton
                taille="petite"
                variante="discret"
                aria-label={`Retirer : ${TYPES_PREUVE[preuve.type]}`}
                onClick={() => retrait.mutate(preuve.id)}
                disabled={retrait.isPending}
              >
                <Trash className="size-4" aria-hidden />
              </Bouton>
            </li>
          ))}
        </ul>
      )}
      {retrait.isError && <Alerte>{messageErreur(retrait.error)}</Alerte>}
      {places > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Type de preuve"
            value={type}
            onChange={(e) => setType(e.target.value as TypePreuve)}
            className="h-12 rounded-full border bg-card px-4 text-sm font-semibold shadow-sm"
          >
            {Object.entries(TYPES_PREUVE).map(([valeur, texte]) => (
              <option key={valeur} value={valeur}>
                {texte}
              </option>
            ))}
          </select>
          <BoutonPhotos surPhotos={(photos) => photos.slice(0, places).forEach((p) => void ajouterPreuve(type, p))}>
            Ajouter une preuve
          </BoutonPhotos>
        </div>
      )}
    </>
  )
}

function Informations({ dossier, modifiable }: { dossier: Candidature; modifiable: boolean }) {
  const relire = useRelire()
  const [metiers, setMetiers] = useState(dossier.metiers)
  const [communes, setCommunes] = useState(dossier.communes)
  const [paiement, setPaiement] = useState(dossier.numero_paiement)
  const [referenceNom, setReferenceNom] = useState(dossier.reference_nom ?? '')
  const [referenceTelephone, setReferenceTelephone] = useState(dossier.reference_telephone ?? '')
  const correction = useMutation({
    mutationFn: () =>
      corrigerDossier({
        metiers,
        communes,
        numero_paiement: paiement,
        reference_nom: referenceNom.trim() || null,
        reference_telephone: referenceTelephone.trim() || null,
      }),
    onSuccess: relire,
  })

  if (!modifiable) {
    return (
      <dl className="divide-y overflow-hidden rounded-2xl bg-muted/50">
        <div className="px-4 py-3">
          <dt className="text-xs text-muted-foreground">Métiers : </dt>
          <dd className="text-sm font-semibold">{dossier.metiers.map((m) => METIERS[m]).join(', ')}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-xs text-muted-foreground">Communes : </dt>
          <dd className="text-sm font-semibold">{dossier.communes.map((c) => COMMUNES[c]).join(', ')}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-xs text-muted-foreground">Paiements sur : </dt>
          <dd className="text-sm font-semibold">{dossier.numero_paiement}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-xs text-muted-foreground">Référence : </dt>
          <dd className="text-sm font-semibold">
            {dossier.reference_nom} · {dossier.reference_telephone}
          </dd>
        </div>
      </dl>
    )
  }

  const telephoneValide = (valeur: string) => normaliserTelephone(valeur) !== null
  const valide =
    metiers.length > 0 &&
    communes.length > 0 &&
    telephoneValide(paiement) &&
    (referenceTelephone.trim() === '' || telephoneValide(referenceTelephone))
  return (
    <div className="space-y-4">
      <Cases libelle="Vos métiers" options={METIERS} valeurs={metiers} surChangement={setMetiers} />
      <Cases libelle="Communes où vous intervenez" options={COMMUNES} valeurs={communes} surChangement={setCommunes} />
      <Champ
        libelle="Numéro Mobile Money"
        type="tel"
        inputMode="tel"
        value={paiement}
        onChange={(e) => setPaiement(e.target.value)}
      />
      <Champ libelle="Nom de votre référence" value={referenceNom} onChange={(e) => setReferenceNom(e.target.value)} />
      <Champ
        libelle="Téléphone de votre référence"
        type="tel"
        inputMode="tel"
        value={referenceTelephone}
        onChange={(e) => setReferenceTelephone(e.target.value)}
      />
      {correction.isError && <Alerte>{messageErreur(correction.error)}</Alerte>}
      {correction.isSuccess && !correction.isPending && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-succes-fonce">
          <CheckCircle className="size-4" aria-hidden /> Enregistré.
        </p>
      )}
      <Bouton
        variante="contour"
        className="w-full sm:w-auto"
        onClick={() => correction.mutate()}
        disabled={!valide || correction.isPending}
      >
        Enregistrer
      </Bouton>
    </div>
  )
}

export function DossierInscription() {
  const relire = useRelire()
  const navigate = useNavigate()
  const { data: dossier, isPending, error } = useQuery(requeteCandidature)
  const envois = useEnvois().filter((envoi) => envoi.nature === 'document')
  const envoi = useMutation({ mutationFn: envoyerDossier, onSuccess: relire })

  if (isPending) return <Chargement lignes={4} />
  if (!dossier) return <Alerte>{messageErreur(error)}</Alerte>

  if (dossier.statut === 'suspendu') {
    return (
      <section className="space-y-6">
        <EnTetePage titre="Compte suspendu" />
        <Alerte>Votre compte est suspendu. Appelez BARA’CHAP pour en connaître la raison.</Alerte>
      </section>
    )
  }

  const modifiable = dossier.statut === 'en_attente' || dossier.statut === 'refuse'
  const enAttente = (chemin: string) => envois.filter((e) => e.chemin.endsWith(chemin) && e.etat === 'en_attente')
  const pretAEnvoyer = dossier.manques.length === 0 && envois.length === 0
  const pieces = [
    { libelle: 'Photo du visage', fait: dossier.a_une_photo },
    { libelle: 'Pièce d’identité', fait: dossier.a_une_piece_identite },
    { libelle: 'Preuves du métier', fait: dossier.preuves.length > 0 },
    { libelle: 'Référence', fait: Boolean(dossier.reference_nom && dossier.reference_telephone) },
  ]

  return (
    <section className="space-y-6">
      <EnTetePage
        titre={dossier.statut === 'valide' ? 'Mon dossier' : 'Mon inscription'}
        retour={dossier.statut === 'valide' ? { to: '/compte', libelle: 'Compte' } : undefined}
        sousTitre={
          modifiable
            ? 'Complétez les étapes ci-dessous, puis envoyez votre dossier. Vous pourrez recevoir des missions dès qu’il sera validé.'
            : undefined
        }
      />
      {dossier.statut === 'en_attente' && (
        <Bandeau ton="attente" titre="Dossier à compléter">
          <p>Ajoutez les pièces qui manquent, puis envoyez-le pour examen.</p>
        </Bandeau>
      )}
      {dossier.statut === 'a_examiner' && (
        <Bandeau ton="examen" titre="En cours d’examen">
          <div role="status">
            Dossier envoyé{dossier.envoye_le && ` le ${formaterDateHeure(dossier.envoye_le)}`}. BARA’CHAP vérifie vos
            documents et appelle votre référence. Vous recevrez un e-mail dès que votre compte sera validé.
          </div>
        </Bandeau>
      )}
      {dossier.statut === 'valide' && (
        <Bandeau ton="valide" titre="Compte actif">
          <div role="status" className="space-y-3">
            <p>Votre compte est validé.</p>
            <Bouton
              taille="petite"
              className="w-full sm:w-auto"
              onClick={() => void relire().then(() => navigate({ to: '/reparateur' }))}
            >
              Voir mes missions
            </Bouton>
          </div>
        </Bandeau>
      )}
      {dossier.statut === 'refuse' && (
        <Bandeau ton="refuse" titre="Dossier refusé">
          <div role="alert">
            Dossier refusé{dossier.motif_refus && ` : ${dossier.motif_refus}`}. Corrigez-le puis renvoyez-le.
          </div>
        </Bandeau>
      )}

      {dossier.statut !== 'valide' && <ListePieces pieces={pieces} />}

      <EnvoisEnAttente envois={envois} />

      <Etape fait={dossier.a_une_photo} titre="Photo de votre visage">
        <p className="text-sm text-muted-foreground">Le client la verra avant votre arrivée.</p>
        {modifiable && (
          <BoutonPhotos
            multiple={false}
            desactive={enAttente('/photo').length > 0}
            surPhotos={([photo]) => photo && void envoyerDocument('photo', photo)}
          >
            {dossier.a_une_photo ? 'Remplacer la photo' : 'Prendre la photo'}
          </BoutonPhotos>
        )}
      </Etape>

      <Etape fait={dossier.a_une_piece_identite} titre="Pièce d’identité">
        <p className="text-sm text-muted-foreground">
          CNI, passeport ou attestation d’identité. Vue par BARA’CHAP seulement.
        </p>
        {modifiable && (
          <BoutonPhotos
            multiple={false}
            desactive={enAttente('/piece-identite').length > 0}
            surPhotos={([photo]) => photo && void envoyerDocument('piece-identite', photo)}
          >
            {dossier.a_une_piece_identite ? 'Remplacer la photo' : 'Photographier la pièce'}
          </BoutonPhotos>
        )}
      </Etape>

      <Etape fait={dossier.preuves.length > 0} titre="Preuves de votre métier">
        {modifiable ? (
          <Preuves dossier={dossier} enAttente={enAttente('/preuves').length} />
        ) : (
          <p className="text-sm text-muted-foreground">{dossier.preuves.length} preuve(s) envoyée(s).</p>
        )}
      </Etape>

      <Etape fait={Boolean(dossier.reference_nom && dossier.reference_telephone)} titre="Vos informations">
        <Informations dossier={dossier} modifiable={modifiable} />
      </Etape>

      {modifiable && (
        <Carte className={cn('space-y-3', pretAEnvoyer && 'ring-2 ring-primary')}>
          <p className="font-bold">{pretAEnvoyer ? 'Tout est prêt\u00a0!' : 'Envoi pour examen'}</p>
          {dossier.manques.length > 0 && (
            <p className="text-sm text-muted-foreground">Il manque : {dossier.manques.join(', ')}.</p>
          )}
          {envois.length > 0 && (
            <p className="text-sm text-muted-foreground">Attendez que vos photos soient envoyées.</p>
          )}
          {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
          <Bouton
            taille="grande"
            className="w-full"
            onClick={() => envoi.mutate()}
            disabled={!pretAEnvoyer || envoi.isPending}
          >
            {envoi.isPending ? 'Envoi…' : 'Envoyer mon dossier'}
          </Bouton>
        </Carte>
      )}
    </section>
  )
}
