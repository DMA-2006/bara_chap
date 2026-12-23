/**
 * Un réparateur vu par l'équipe. Pour l'administrateur : le dossier de candidature et la
 * décision (valider, refuser avec un motif que le candidat lira, suspendre).
 *
 * Valider exige deux constats que seul l'administrateur peut faire : contrat signé et pièce
 * d'identité vérifiée (des dates). La pièce d'identité et les preuves ne s'ouvrent qu'à la
 * demande, car le back note chaque ouverture.
 */
import { type QueryKey, useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query'
import {
  CalendarCheck,
  CalendarDots,
  MapPin,
  Phone,
  Power,
  SealCheck,
  ShieldCheck,
  Signature,
  User,
  Wallet,
  Wrench,
} from '@phosphor-icons/react'
import { useState } from 'react'

import { METIERS } from '@/api/demandes'
import { requeteReparateur } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { MOYENS_PAIEMENT } from '@/api/paiements'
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
  requeteProfilPrestataire,
  suspendreReparateur,
  validerReparateur,
} from '@/api/reseau-reparateurs'
import type { Role } from '@/api/types'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, ListeCarte, Rubrique } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { useAdresseLocale } from '@/lib/apercu'
import { formaterDate, formaterDateHeure, formaterTelephone } from '@/lib/formats'
import { COMMUNES } from '@/lib/validation'

import { LigneInfo } from '../LigneInfo'
import { BadgeReparateur } from './BadgeReparateur'
import { ProfilPublic } from './ProfilPublic'

/** Abidjan est à UTC+0 : la date du jour s'écrit en UTC. */
const aujourdhui = () => new Date().toISOString().slice(0, 10)

function useRelire() {
  const clientRequetes = useQueryClient()
  return () => clientRequetes.invalidateQueries({ queryKey: CLE_RESEAU })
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
    <figure className="space-y-1.5">
      <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-muted">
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
    <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-doux shadow-carte ring-4 ring-card sm:size-24">
      {adresse ? (
        <img src={adresse} alt={`Photo de ${reparateur.nom}`} className="size-full object-cover" />
      ) : (
        <User className="size-9 text-primary" aria-label="Pas de photo" />
      )}
    </span>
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
    <div className="space-y-4">
      <h3 className="font-bold">Vérifications</h3>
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
    <div className="space-y-4 border-t pt-6">
      <h3 className="font-bold">Décision</h3>
      {validable && manque.length > 0 && (
        <p className="rounded-2xl bg-attention/18 px-4 py-3 text-sm font-medium text-attention-fonce">
          Pour valider, il manque : {manque.join(', ')}.
        </p>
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
        <div className="space-y-3 rounded-2xl bg-muted/60 p-4">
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
  if (!dossier) return error ? <Alerte>{messageErreur(error)}</Alerte> : <Chargement lignes={2} />

  return (
    <div className="space-y-7">
      <Rubrique titre="Dossier de candidature">
        <Carte className="space-y-5">
          {dossier.motif_refus && (
            <Alerte ton="info">Motif du dernier refus, lu par le candidat : {dossier.motif_refus}</Alerte>
          )}
          {dossier.statut === 'en_attente' && dossier.manques.length > 0 && (
            <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
              Pas encore envoyé. Il manque au candidat : {dossier.manques.join(', ')}.
            </p>
          )}
          <div className="flex items-center gap-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Phone className="size-[18px]" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">Référence à appeler</p>
              <p className="text-sm font-semibold">
                {dossier.reference_nom ? (
                  <>
                    {dossier.reference_nom}
                    {dossier.reference_telephone && (
                      <>
                        {' · '}
                        <a
                          className="underline decoration-border underline-offset-4 hover:decoration-foreground"
                          href={`tel:${dossier.reference_telephone}`}
                        >
                          {formaterTelephone(dossier.reference_telephone)}
                        </a>
                      </>
                    )}
                  </>
                ) : (
                  <span className="font-normal text-muted-foreground">Aucune</span>
                )}
              </p>
            </div>
          </div>

          <div className="space-y-3 border-t pt-5">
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
          </div>
        </Carte>
      </Rubrique>

      <Carte className="space-y-6">
        <Verifications key={`${dossier.contrat_signe_le}-${dossier.identite_verifiee_le}`} dossier={dossier} />
        <Decision dossier={dossier} />
      </Carte>
    </div>
  )
}

/**
 * Où travaille le réparateur : sa position publiée (arrondie à ≈ 110 m, ou le centre de sa
 * première commune) en zone sur une carte intégrée. Jamais sa position exacte.
 */
function ZoneReparateur({ reparateurId }: { reparateurId: string }) {
  const { data: profil } = useQuery(requeteProfilPrestataire(reparateurId))
  const point = profil?.position_approx
  if (!point) return null
  return (
    <section aria-labelledby="zone-reparateur" className="overflow-hidden rounded-2xl bg-card shadow-carte">
      <CarteIntegree
        marqueurs={[
          {
            id: 'zone',
            genre: 'zone',
            point,
            rayon_m: profil.distance_approx ? 1500 : 300,
            couleur: '#5E5CE6',
            libelle: 'Zone du réparateur (approximative)',
          },
        ]}
        centre={point}
        zoom={profil.distance_approx ? 13 : 15}
        hauteur={200}
        libelle="Carte de la zone du réparateur"
      />
      <div className="flex items-start gap-3 p-4">
        <TuileIcone icone={MapPin} teinte="indigo" />
        <div>
          <h2 id="zone-reparateur" className="text-[15px] font-bold">
            Sa zone
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {profil.distance_approx
              ? 'Pas de position donnée : centre de sa commune.'
              : 'Position approximative, à environ 100 m.'}
          </p>
        </div>
      </div>
    </section>
  )
}

export function FicheReparateur({ reparateurId, role }: { reparateurId: string; role: Role }) {
  const { data: reparateur, error } = useQuery(requeteReparateur(reparateurId))
  const retour = {
    to: '/equipe/reparateurs',
    search: reparateur ? { statut: reparateur.statut } : {},
    libelle: 'Réparateurs',
  } as const
  if (!reparateur) {
    return (
      <div className="space-y-6">
        <EnTetePage titre="Réparateur" retour={retour} />
        {error ? <Alerte>{messageErreur(error)}</Alerte> : <Chargement lignes={3} />}
      </div>
    )
  }

  return (
    <article className="space-y-6">
      <EnTetePage
        retour={retour}
        titre={
          <span className="flex items-center gap-4">
            <Photo reparateur={reparateur} />
            <span className="min-w-0 space-y-1.5">
              <span className="block">{reparateur.nom}</span>
              <BadgeReparateur statut={reparateur.statut} />
            </span>
          </span>
        }
        actions={
          <a
            href={`tel:${reparateur.telephone}`}
            className={variantesBouton({ variante: 'principal', taille: 'petite' })}
          >
            <Phone className="size-4" weight="fill" aria-hidden /> Appeler
          </a>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <aside className="space-y-3 lg:sticky lg:top-6 lg:order-2">
          <h2 className="px-1 text-[17px] font-bold">Informations</h2>
          <ListeCarte>
            <LigneInfo icone={Phone} teinte="vert" libelle="Téléphone">
              <a
                className="underline decoration-border underline-offset-4 hover:decoration-foreground"
                href={`tel:${reparateur.telephone}`}
              >
                {formaterTelephone(reparateur.telephone)}
              </a>
            </LigneInfo>
            <LigneInfo icone={Wallet} teinte="indigo" libelle="Où le payer">
              {reparateur.moyen_paiement ? `${MOYENS_PAIEMENT[reparateur.moyen_paiement]} · ` : ''}
              {formaterTelephone(reparateur.numero_paiement)}
            </LigneInfo>
            <LigneInfo icone={Wrench} teinte="orange" libelle="Métiers">
              {reparateur.metiers.map((m) => METIERS[m]).join(', ')}
            </LigneInfo>
            <LigneInfo icone={MapPin} teinte="rouge" libelle="Communes">
              {reparateur.communes.map((c) => COMMUNES[c]).join(', ')}
            </LigneInfo>
            {reparateur.inscrit_le && (
              <LigneInfo icone={CalendarDots} teinte="bleu" libelle="Inscrit le">
                {formaterDateHeure(reparateur.inscrit_le)}
              </LigneInfo>
            )}
            {reparateur.envoye_le && (
              <LigneInfo icone={CalendarCheck} teinte="cyan" libelle="Dossier envoyé le">
                {formaterDateHeure(reparateur.envoye_le)}
              </LigneInfo>
            )}
            <LigneInfo icone={Signature} teinte="violet" libelle="Contrat signé le">
              {reparateur.contrat_signe_le ? formaterDate(reparateur.contrat_signe_le) : '—'}
            </LigneInfo>
            <LigneInfo icone={ShieldCheck} teinte="menthe" libelle="Identité vérifiée le">
              {reparateur.identite_verifiee_le ? formaterDate(reparateur.identite_verifiee_le) : '—'}
            </LigneInfo>
            {!reparateur.actif && (
              <LigneInfo icone={Power} libelle="Compte">
                Désactivé
              </LigneInfo>
            )}
          </ListeCarte>
          <ZoneReparateur reparateurId={reparateurId} />
        </aside>

        <div className="min-w-0 space-y-7 lg:order-1">
          <ProfilPublic prestataireId={reparateurId} />
          {role === 'admin' ? (
            <DossierAdmin reparateurId={reparateurId} />
          ) : (
            <Carte className="flex items-start gap-3.5">
              <TuileIcone icone={SealCheck} teinte="indigo" />
              <p className="text-sm text-muted-foreground">
                Seul un administrateur examine les candidatures et décide de valider, refuser ou suspendre.
              </p>
            </Carte>
          )}
        </div>
      </div>
    </article>
  )
}
