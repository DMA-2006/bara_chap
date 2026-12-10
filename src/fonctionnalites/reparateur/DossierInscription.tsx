/**
 * Le dossier d'inscription du réparateur, jusqu'à sa validation par BARA'CHAP.
 *
 * Photo, pièce d'identité et preuves passent par la file d'envoi : on peut les prendre sans
 * réseau. Le dossier ne s'envoie pour examen qu'une fois tout reçu par le serveur.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { CircleCheck, CircleDashed, Trash2 } from 'lucide-react'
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
import { Champ } from '@/composants/ui/champ'
import { EnvoisEnAttente } from '@/fonctionnalites/demandes/EnvoisEnAttente'
import { formaterDateHeure } from '@/lib/formats'
import { useEnvois } from '@/lib/reseau'
import { COMMUNES, normaliserTelephone } from '@/lib/validation'

const PREUVES_MAX = 8

function Etape({ fait, titre, children }: { fait: boolean; titre: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border bg-background p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        {fait ? (
          <CircleCheck className="size-5 text-emerald-600" aria-label="Fait" />
        ) : (
          <CircleDashed className="size-5 text-muted-foreground" aria-label="À faire" />
        )}
        {titre}
      </h2>
      {children}
    </section>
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
        <ul className="divide-y rounded-md border text-sm">
          {dossier.preuves.map((preuve) => (
            <li key={preuve.id} className="flex items-center gap-2 px-3 py-2">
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
                <Trash2 className="size-4" aria-hidden />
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
            className="h-11 rounded-md border bg-background px-3 text-sm"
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
      <dl className="space-y-1 text-sm">
        <div>
          <dt className="inline text-muted-foreground">Métiers : </dt>
          <dd className="inline">{dossier.metiers.map((m) => METIERS[m]).join(', ')}</dd>
        </div>
        <div>
          <dt className="inline text-muted-foreground">Communes : </dt>
          <dd className="inline">{dossier.communes.map((c) => COMMUNES[c]).join(', ')}</dd>
        </div>
        <div>
          <dt className="inline text-muted-foreground">Paiements sur : </dt>
          <dd className="inline">{dossier.numero_paiement}</dd>
        </div>
        <div>
          <dt className="inline text-muted-foreground">Référence : </dt>
          <dd className="inline">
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
      {correction.isSuccess && !correction.isPending && <p className="text-sm text-emerald-700">Enregistré.</p>}
      <Bouton variante="contour" onClick={() => correction.mutate()} disabled={!valide || correction.isPending}>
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

  if (isPending) return <p className="text-sm text-muted-foreground">Chargement…</p>
  if (!dossier) return <Alerte>{messageErreur(error)}</Alerte>

  if (dossier.statut === 'suspendu') {
    return (
      <section className="space-y-3">
        <h1 className="text-xl font-semibold">Compte suspendu</h1>
        <Alerte>Votre compte est suspendu. Appelez BARA’CHAP pour en connaître la raison.</Alerte>
      </section>
    )
  }

  const modifiable = dossier.statut === 'en_attente' || dossier.statut === 'refuse'
  const enAttente = (chemin: string) => envois.filter((e) => e.chemin.endsWith(chemin) && e.etat === 'en_attente')
  const pretAEnvoyer = dossier.manques.length === 0 && envois.length === 0

  return (
    <section className="space-y-5">
      <header className="space-y-2">
        <h1 className="text-xl font-semibold">{dossier.statut === 'valide' ? 'Mon dossier' : 'Mon inscription'}</h1>
        {dossier.statut === 'a_examiner' && (
          <Alerte ton="info">
            Dossier envoyé{dossier.envoye_le && ` le ${formaterDateHeure(dossier.envoye_le)}`}. BARA’CHAP vérifie vos
            documents et appelle votre référence. Vous recevrez un e-mail dès que votre compte sera validé.
          </Alerte>
        )}
        {dossier.statut === 'valide' && (
          <Alerte ton="info">
            <span className="flex flex-wrap items-center justify-between gap-2">
              Votre compte est validé.
              <Bouton taille="petite" onClick={() => void relire().then(() => navigate({ to: '/reparateur' }))}>
                Voir mes missions
              </Bouton>
            </span>
          </Alerte>
        )}
        {dossier.statut === 'refuse' && (
          <Alerte>
            Dossier refusé{dossier.motif_refus && ` : ${dossier.motif_refus}`}. Corrigez-le puis renvoyez-le.
          </Alerte>
        )}
        {modifiable && (
          <p className="text-sm text-muted-foreground">
            Complétez les étapes ci-dessous, puis envoyez votre dossier. Vous pourrez recevoir des missions dès qu’il
            sera validé.
          </p>
        )}
      </header>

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
        <div className="space-y-2">
          {dossier.manques.length > 0 && (
            <p className="text-sm text-muted-foreground">Il manque : {dossier.manques.join(', ')}.</p>
          )}
          {envois.length > 0 && (
            <p className="text-sm text-muted-foreground">Attendez que vos photos soient envoyées.</p>
          )}
          {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
          <Bouton className="w-full" onClick={() => envoi.mutate()} disabled={!pretAEnvoyer || envoi.isPending}>
            {envoi.isPending ? 'Envoi…' : 'Envoyer mon dossier'}
          </Bouton>
        </div>
      )}
    </section>
  )
}
