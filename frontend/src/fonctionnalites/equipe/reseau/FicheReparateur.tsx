/**
 * Un réparateur vu par l'équipe. Pour l'administrateur : le dossier de candidature et la
 * décision (valider, refuser avec un motif que le candidat lira, suspendre).
 *
 * Valider exige deux constats que seul l'administrateur peut faire : contrat signé et pièce
 * d'identité vérifiée (des dates). La pièce d'identité et les preuves ne s'ouvrent qu'à la
 * demande, car le back note chaque ouverture.
 */
import { type QueryKey, useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, UserRound } from 'lucide-react'
import { useState } from 'react'

import { METIERS } from '@/api/demandes'
import { requeteReparateur } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { TYPES_PREUVE } from '@/api/reparateur'
import {
  CLE_RESEAU,
  type DossierCandidat,
  enregistrerVerifications,
  type ReparateurInterne,
  REFUSABLES,
  refuserReparateur,
  requeteDossierCandidat,
  requetePhoto,
  requetePieceIdentite,
  requetePreuve,
  suspendreReparateur,
  validerReparateur,
} from '@/api/reseau-reparateurs'
import type { Role } from '@/api/types'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { useAdresseLocale } from '@/lib/apercu'
import { formaterDate, formaterDateHeure, formaterTelephone } from '@/lib/formats'
import { COMMUNES } from '@/lib/validation'

import { BadgeReparateur } from './BadgeReparateur'

/** Abidjan est à UTC+0 : la date du jour s'écrit en UTC. */
const aujourdhui = () => new Date().toISOString().slice(0, 10)

function useRelire() {
  const clientRequetes = useQueryClient()
  return () => clientRequetes.invalidateQueries({ queryKey: CLE_RESEAU })
}

function Ligne({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{terme}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  )
}

type RequeteImage = UseQueryOptions<Blob, Error, Blob, QueryKey>

/** Une image du dossier, chargée seulement quand on la demande (chaque ouverture est notée). */
function ImageSurDemande({ libelle, requete }: { libelle: string; requete: RequeteImage }) {
  const [ouverte, setOuverte] = useState(false)
  const { data, error, isFetching } = useQuery({ ...requete, enabled: ouverte })
  const adresse = useAdresseLocale(data)
  if (!ouverte) {
    return (
      <Bouton taille="petite" variante="contour" onClick={() => setOuverte(true)}>
        Afficher : {libelle}
      </Bouton>
    )
  }
  if (error) return <Alerte>{messageErreur(error)}</Alerte>
  return (
    <figure className="space-y-1">
      <div className="aspect-[4/3] overflow-hidden rounded-md border bg-muted">
        {adresse ? (
          <a href={adresse} target="_blank" rel="noreferrer" aria-label={`Agrandir : ${libelle}`}>
            <img src={adresse} alt={libelle} className="size-full object-contain" />
          </a>
        ) : (
          <div className={isFetching ? 'size-full animate-pulse' : 'size-full'} />
        )}
      </div>
      <figcaption className="text-xs text-muted-foreground">{libelle}</figcaption>
    </figure>
  )
}

function Photo({ reparateur }: { reparateur: ReparateurInterne }) {
  const { data } = useQuery({ ...requetePhoto(reparateur.id), enabled: reparateur.a_une_photo })
  const adresse = useAdresseLocale(data)
  return (
    <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted">
      {adresse ? (
        <img src={adresse} alt={`Photo de ${reparateur.nom}`} className="size-full object-cover" />
      ) : (
        <UserRound className="size-8 text-muted-foreground" aria-label="Pas de photo" />
      )}
    </div>
  )
}

/** Contrat signé, identité vérifiée : les deux constats qui permettent de valider. */
function Verifications({ dossier }: { dossier: DossierCandidat }) {
  const relire = useRelire()
  const [contrat, setContrat] = useState(dossier.contrat_signe_le ?? '')
  const [identite, setIdentite] = useState(dossier.identite_verifiee_le ?? '')
  const changements = {
    ...(contrat && contrat !== dossier.contrat_signe_le ? { contrat_signe_le: contrat } : {}),
    ...(identite && identite !== dossier.identite_verifiee_le ? { identite_verifiee_le: identite } : {}),
  }
  const enregistrement = useMutation({
    mutationFn: () => enregistrerVerifications(dossier.id, changements),
    onSuccess: relire,
  })
  const futur = (date: string) => (date > aujourdhui() ? 'Une date passée ou aujourd’hui' : undefined)

  return (
    <div className="space-y-3">
      <h3 className="font-medium">Vérifications</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Champ
          libelle="Contrat signé le"
          type="date"
          max={aujourdhui()}
          value={contrat}
          onChange={(e) => setContrat(e.target.value)}
          erreur={futur(contrat)}
        />
        <Champ
          libelle="Pièce d’identité vérifiée le"
          type="date"
          max={aujourdhui()}
          value={identite}
          onChange={(e) => setIdentite(e.target.value)}
          erreur={futur(identite)}
          aide={dossier.a_une_piece_identite ? undefined : 'Aucune pièce d’identité envoyée.'}
        />
      </div>
      {enregistrement.isError && <Alerte>{messageErreur(enregistrement.error)}</Alerte>}
      <Bouton
        taille="petite"
        variante="contour"
        onClick={() => enregistrement.mutate()}
        disabled={
          Object.keys(changements).length === 0 ||
          Boolean(futur(contrat) || futur(identite)) ||
          enregistrement.isPending
        }
      >
        Enregistrer les vérifications
      </Bouton>
    </div>
  )
}

/** Valider, refuser ou suspendre. */
function Decision({ dossier }: { dossier: DossierCandidat }) {
  const relire = useRelire()
  const [etape, setEtape] = useState<'choix' | 'refus' | 'suspension'>('choix')
  const [motif, setMotif] = useState('')
  const validation = useMutation({ mutationFn: () => validerReparateur(dossier.id), onSuccess: relire })
  const refus = useMutation({
    mutationFn: () => refuserReparateur(dossier.id, motif.trim()),
    onSuccess: async () => {
      await relire()
      setEtape('choix')
      setMotif('')
    },
  })
  const suspension = useMutation({
    mutationFn: () => suspendreReparateur(dossier.id),
    onSuccess: async () => {
      await relire()
      setEtape('choix')
    },
  })
  // Un candidat inscrit en ligne doit d'abord envoyer son dossier ; un réparateur saisi par
  // l'administrateur (sans inscription) se valide directement.
  const validable =
    dossier.statut === 'a_examiner' ||
    dossier.statut === 'suspendu' ||
    (dossier.statut === 'en_attente' && !dossier.inscrit_le)
  const manque = [
    ...(dossier.contrat_signe_le ? [] : ['contrat signé']),
    ...(dossier.identite_verifiee_le ? [] : ['pièce d’identité vérifiée']),
  ]
  const erreur = validation.error ?? refus.error ?? suspension.error

  return (
    <div className="space-y-3">
      <h3 className="font-medium">Décision</h3>
      {validable && manque.length > 0 && (
        <p className="text-sm text-amber-900">Pour valider, il manque : {manque.join(', ')}.</p>
      )}
      {erreur && <Alerte>{messageErreur(erreur)}</Alerte>}

      {etape === 'choix' && (
        <div className="flex flex-wrap gap-2">
          {validable && (
            <Bouton onClick={() => validation.mutate()} disabled={manque.length > 0 || validation.isPending}>
              {dossier.statut === 'suspendu' ? 'Réactiver' : 'Valider le réparateur'}
            </Bouton>
          )}
          {REFUSABLES.has(dossier.statut) && (
            <Bouton variante="contour" onClick={() => setEtape('refus')}>
              {dossier.statut === 'refuse' ? 'Modifier le motif du refus' : 'Refuser'}
            </Bouton>
          )}
          {dossier.statut === 'valide' && (
            <Bouton variante="contour" onClick={() => setEtape('suspension')}>
              Suspendre
            </Bouton>
          )}
        </div>
      )}

      {etape === 'refus' && (
        <div className="space-y-3">
          <ZoneTexte
            libelle="Ce que le candidat doit corriger"
            aide="Il lira ce message, corrigera son dossier et pourra le renvoyer."
            rows={3}
            maxLength={500}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Bouton variante="danger" onClick={() => refus.mutate()} disabled={!motif.trim() || refus.isPending}>
              Refuser la candidature
            </Bouton>
            <Bouton variante="discret" onClick={() => setEtape('choix')}>
              Annuler
            </Bouton>
          </div>
        </div>
      )}

      {etape === 'suspension' && (
        <div className="space-y-3 rounded-md bg-muted/60 p-3">
          <p className="text-sm">
            Suspendu, il ne reçoit plus de consultation ni de nouvelle mission. Vous pourrez le réactiver.
          </p>
          <div className="flex flex-wrap gap-2">
            <Bouton variante="danger" onClick={() => suspension.mutate()} disabled={suspension.isPending}>
              Suspendre {dossier.nom}
            </Bouton>
            <Bouton variante="discret" onClick={() => setEtape('choix')}>
              Annuler
            </Bouton>
          </div>
        </div>
      )}
    </div>
  )
}

/** Le dossier de candidature : réservé à l'administrateur, son ouverture est notée. */
function DossierAdmin({ reparateurId }: { reparateurId: string }) {
  const { data: dossier, error } = useQuery(requeteDossierCandidat(reparateurId))
  if (!dossier) return error ? <Alerte>{messageErreur(error)}</Alerte> : null

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border bg-background p-4">
        <h2 className="font-semibold">Dossier de candidature</h2>
        {dossier.motif_refus && (
          <Alerte ton="info">Motif du dernier refus, lu par le candidat : {dossier.motif_refus}</Alerte>
        )}
        {dossier.statut === 'en_attente' && dossier.manques.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Pas encore envoyé. Il manque au candidat : {dossier.manques.join(', ')}.
          </p>
        )}
        <dl className="divide-y">
          <Ligne terme="Référence à appeler">
            {dossier.reference_nom ? (
              <>
                {dossier.reference_nom}
                {dossier.reference_telephone && (
                  <>
                    {' · '}
                    <a className="text-primary underline" href={`tel:${dossier.reference_telephone}`}>
                      {formaterTelephone(dossier.reference_telephone)}
                    </a>
                  </>
                )}
              </>
            ) : (
              <span className="text-muted-foreground">Aucune</span>
            )}
          </Ligne>
        </dl>

        <p className="text-xs text-muted-foreground">
          La pièce d’identité et les preuves s’ouvrent à la demande : chaque ouverture est notée.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {dossier.a_une_piece_identite ? (
            <ImageSurDemande libelle="Pièce d’identité" requete={requetePieceIdentite(dossier.id)} />
          ) : (
            <p className="text-sm text-muted-foreground">Pas de pièce d’identité.</p>
          )}
          {dossier.preuves.map((preuve) => (
            <ImageSurDemande
              key={preuve.id}
              libelle={`${TYPES_PREUVE[preuve.type]} (${formaterDateHeure(preuve.cree_le)})`}
              requete={requetePreuve(dossier.id, preuve.id)}
            />
          ))}
        </div>
        {dossier.preuves.length === 0 && <p className="text-sm text-muted-foreground">Aucune preuve de métier.</p>}
      </section>

      <section className="space-y-6 rounded-lg border bg-background p-4">
        <Verifications key={`${dossier.contrat_signe_le}-${dossier.identite_verifiee_le}`} dossier={dossier} />
        <Decision dossier={dossier} />
      </section>
    </div>
  )
}

export function FicheReparateur({ reparateurId, role }: { reparateurId: string; role: Role }) {
  const { data: reparateur, error } = useQuery(requeteReparateur(reparateurId))
  const retour = (
    <Link
      to="/equipe/reparateurs"
      search={reparateur ? { statut: reparateur.statut } : {}}
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> Réparateurs
    </Link>
  )
  if (!reparateur) {
    return (
      <div className="space-y-4">
        {retour}
        {error ? <Alerte>{messageErreur(error)}</Alerte> : <p className="text-sm text-muted-foreground">Chargement…</p>}
      </div>
    )
  }

  return (
    <article className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-6">
        <header className="space-y-3">
          {retour}
          <div className="flex items-center gap-4">
            <Photo reparateur={reparateur} />
            <div className="space-y-1">
              <h1 className="text-xl font-semibold">{reparateur.nom}</h1>
              <BadgeReparateur statut={reparateur.statut} />
            </div>
          </div>
        </header>
        <dl className="divide-y rounded-lg border bg-background px-4 py-2">
          <Ligne terme="Téléphone">
            <a className="text-primary underline" href={`tel:${reparateur.telephone}`}>
              {formaterTelephone(reparateur.telephone)}
            </a>
          </Ligne>
          <Ligne terme="Numéro de paiement">{formaterTelephone(reparateur.numero_paiement)}</Ligne>
          <Ligne terme="Métiers">{reparateur.metiers.map((m) => METIERS[m]).join(', ')}</Ligne>
          <Ligne terme="Communes">{reparateur.communes.map((c) => COMMUNES[c]).join(', ')}</Ligne>
          {reparateur.inscrit_le && <Ligne terme="Inscrit le">{formaterDateHeure(reparateur.inscrit_le)}</Ligne>}
          {reparateur.envoye_le && <Ligne terme="Dossier envoyé le">{formaterDateHeure(reparateur.envoye_le)}</Ligne>}
          <Ligne terme="Contrat signé le">
            {reparateur.contrat_signe_le ? formaterDate(reparateur.contrat_signe_le) : '—'}
          </Ligne>
          <Ligne terme="Identité vérifiée le">
            {reparateur.identite_verifiee_le ? formaterDate(reparateur.identite_verifiee_le) : '—'}
          </Ligne>
          {!reparateur.actif && <Ligne terme="Compte">Désactivé</Ligne>}
        </dl>
      </div>

      <div>
        {role === 'admin' ? (
          <DossierAdmin reparateurId={reparateurId} />
        ) : (
          <p className="rounded-lg border border-dashed bg-background p-6 text-sm text-muted-foreground">
            Seul un administrateur examine les candidatures et décide de valider, refuser ou suspendre.
          </p>
        )}
      </div>
    </article>
  )
}
