/**
 * Les travaux, côté client : qui vient et quand, puis les preuves à vérifier.
 *
 * Valider démarre la garantie et déclenche le paiement du réparateur : on fait confirmer.
 * Sans réponse avant l'échéance, le back valide seul ; l'écran le dit. Un problème ouvre un
 * litige que BARA'CHAP tranche ; après validation, c'est la garantie qui prend le relais.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDots, Phone, SealCheck, ShieldCheck, User, WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'

import { CLE_DEMANDES, type Statut } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import {
  type InterventionClient,
  requeteIntervention,
  requetePhotoReparateur,
  requeteRetours,
  signalerPanneGarantie,
  signalerProbleme,
  STATUTS_AVEC_TRAVAUX,
  STATUTS_RETOUR,
  STATUTS_SOUS_GARANTIE,
  validerTravaux,
} from '@/api/travaux-client'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, Rubrique } from '@/composants/ui/carte'
import { Chargement } from '@/composants/ui/etat'
import { SuiviEnDirect } from '@/fonctionnalites/suivi/SuiviEnDirect'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { telephoneAssistance } from '@/fonctionnalites/guidage/contenu'
import { useAdresseLocale } from '@/lib/apercu'
import { formaterCreneau, formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'

import { VignettePiece } from './VignettePiece'

function useRelire() {
  const clientRequetes = useQueryClient()
  return () => clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES })
}

function PhotoReparateur({ demandeId, presente }: { demandeId: string; presente: boolean }) {
  const { data } = useQuery({ ...requetePhotoReparateur(demandeId), enabled: presente })
  const adresse = useAdresseLocale(data)
  return (
    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted ring-4 ring-primary-doux">
      {adresse ? (
        <img src={adresse} alt="Photo du réparateur" className="size-full object-cover" />
      ) : (
        <User className="size-7 text-muted-foreground" aria-hidden />
      )}
    </div>
  )
}

/**
 * Les boutons de contact du pro affecté. Le back ne donne jamais son numéro au client
 * (InterventionClient : « ni téléphone ni coût ») : on passe par l'assistance BARA'CHAP, qui
 * joint le pro. Sans numéro d'assistance configuré, rien n'est affiché.
 */
function ContactPro({ nom }: { nom: string }) {
  const telephone = telephoneAssistance()
  if (!telephone) return null
  const message = encodeURIComponent(`Bonjour BARA’CHAP, au sujet de l’intervention de ${nom}.`)
  return (
    <div className="grid grid-cols-2 gap-2">
      <p className="col-span-2 text-[13px] text-muted-foreground">Une question ? BARA’CHAP joint le pro pour vous.</p>
      <a
        href={`tel:${telephone}`}
        aria-label="Appeler BARA’CHAP"
        className={variantesBouton({ variante: 'doux', taille: 'normale' })}
      >
        <Phone className="size-5" weight="fill" aria-hidden /> Appeler
      </a>
      <a
        href={`https://wa.me/${telephone.replace(/^\+/, '')}?text=${message}`}
        target="_blank"
        rel="noreferrer"
        aria-label="Écrire à BARA’CHAP sur WhatsApp"
        className={cn(variantesBouton({ variante: 'contour', taille: 'normale' }), 'text-succes-fonce')}
      >
        <WhatsappLogo className="size-5" weight="fill" aria-hidden /> WhatsApp
      </a>
    </div>
  )
}

/** Qui vient et quand : la photo sert à reconnaître la personne attendue. */
function QuiVient({ demandeId, intervention }: { demandeId: string; intervention: InterventionClient }) {
  return (
    <Carte className="space-y-4">
      <div className="flex items-center gap-4">
        <PhotoReparateur demandeId={demandeId} presente={intervention.a_une_photo} />
        <div className="min-w-0 space-y-1">
          <p className="flex items-center gap-1.5 text-[17px] font-bold">
            {intervention.reparateur_nom}
            <SealCheck className="size-5 shrink-0 text-info" weight="fill" aria-label="Pro vérifié" />
          </p>
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <CalendarDots className="size-4 shrink-0 text-primary" weight="fill" aria-hidden />
            {formaterCreneau(intervention.creneau_debut, intervention.creneau_fin)}
          </p>
          {intervention.debut_le && (
            <p className="text-xs text-muted-foreground">
              Arrivé le {formaterDateHeure(intervention.debut_le)}
              {intervention.fin_le && ` · terminé le ${formaterDateHeure(intervention.fin_le)}`}
            </p>
          )}
        </div>
      </div>
      <ContactPro nom={intervention.reparateur_nom} />
    </Carte>
  )
}

function Photos({ titre, pieces }: { titre: string; pieces: InterventionClient['photos_avant'] }) {
  if (pieces.length === 0) return null
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{titre}</h3>
      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {pieces.map((piece) => (
          <li key={piece.id}>
            <VignettePiece piece={piece} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Signaler un problème : ouvre un litige, lu par BARA'CHAP seulement. */
function SignalerProbleme({ demandeId, surAnnulation }: { demandeId: string; surAnnulation: () => void }) {
  const relire = useRelire()
  const [motif, setMotif] = useState('')
  const signalement = useMutation({ mutationFn: () => signalerProbleme(demandeId, motif.trim()), onSuccess: relire })
  return (
    <div className="space-y-3">
      <ZoneTexte
        libelle="Quel est le problème ?"
        aide="La fuite continue, le travail n’est pas terminé, le réparateur n’est pas venu… Seul BARA’CHAP lit ce message."
        rows={3}
        maxLength={500}
        value={motif}
        onChange={(e) => setMotif(e.target.value)}
      />
      {signalement.isError && <Alerte>{messageErreur(signalement.error)}</Alerte>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Bouton
          variante="danger"
          onClick={() => signalement.mutate()}
          disabled={!motif.trim() || signalement.isPending}
        >
          {signalement.isPending ? 'Envoi…' : 'Signaler le problème'}
        </Bouton>
        <Bouton variante="discret" onClick={surAnnulation}>
          Annuler
        </Bouton>
      </div>
    </div>
  )
}

/** Les travaux sont terminés : valider, ou signaler un problème. */
function AValider({ demandeId, intervention }: { demandeId: string; intervention: InterventionClient }) {
  const relire = useRelire()
  const [etape, setEtape] = useState<'choix' | 'accord' | 'probleme'>('choix')
  const validation = useMutation({ mutationFn: () => validerTravaux(demandeId), onSuccess: relire })

  return (
    <Carte className="space-y-5 ring-2 ring-primary">
      <div className="space-y-1">
        <h3 className="text-lg font-extrabold">Le travail est-il bien fait ?</h3>
        <p className="text-sm text-muted-foreground">
          Vérifiez sur place et sur les photos du réparateur.
          {intervention.validation_auto_le &&
            ` Sans réponse de votre part avant le ${formaterDateHeure(intervention.validation_auto_le)}, le travail sera considéré comme accepté.`}
        </p>
      </div>
      <Photos titre="Avant" pieces={intervention.photos_avant} />
      <Photos titre="Après" pieces={intervention.photos_apres} />

      {etape === 'choix' && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Bouton taille="grande" className="sm:flex-1" onClick={() => setEtape('accord')}>
            Valider les travaux
          </Bouton>
          <Bouton taille="grande" variante="contour" className="sm:flex-1" onClick={() => setEtape('probleme')}>
            Signaler un problème
          </Bouton>
        </div>
      )}
      {etape === 'accord' && (
        <div className="space-y-3 rounded-2xl bg-muted/60 p-4">
          <p className="text-sm">
            En validant, vous confirmez que le travail est fait. La garantie commence et le réparateur est payé. Une
            panne qui revient ensuite se signale au titre de la garantie.
          </p>
          {validation.isError && <Alerte>{messageErreur(validation.error)}</Alerte>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Bouton onClick={() => validation.mutate()} disabled={validation.isPending}>
              {validation.isPending ? 'Validation…' : 'Je valide les travaux'}
            </Bouton>
            <Bouton variante="discret" onClick={() => setEtape('choix')}>
              Annuler
            </Bouton>
          </div>
        </div>
      )}
      {etape === 'probleme' && <SignalerProbleme demandeId={demandeId} surAnnulation={() => setEtape('choix')} />}
    </Carte>
  )
}

/** Avant ou pendant les travaux : un problème se signale aussi (réparateur absent…). */
function ProblemeAvantFin({ demandeId }: { demandeId: string }) {
  const [ouvert, setOuvert] = useState(false)
  return ouvert ? (
    <Carte>
      <SignalerProbleme demandeId={demandeId} surAnnulation={() => setOuvert(false)} />
    </Carte>
  ) : (
    <Bouton taille="petite" variante="discret" className="text-muted-foreground" onClick={() => setOuvert(true)}>
      Signaler un problème
    </Bouton>
  )
}

const VALIDATIONS: Readonly<Record<NonNullable<InterventionClient['mode_validation']>, string>> = {
  client: 'par vous',
  auto: 'automatiquement, faute de réponse',
  arbitrage: 'par BARA’CHAP',
}

/** Travaux validés : la garantie et les pannes signalées depuis. */
function Garantie({ demandeId, intervention }: { demandeId: string; intervention: InterventionClient }) {
  const relire = useRelire()
  const { data: retours = [] } = useQuery(requeteRetours(demandeId))
  const [ouvert, setOuvert] = useState(false)
  const [description, setDescription] = useState('')
  const signalement = useMutation({
    mutationFn: () => signalerPanneGarantie(demandeId, description.trim()),
    onSuccess: async () => {
      await relire()
      setOuvert(false)
      setDescription('')
    },
  })
  const finGarantie = intervention.fin_garantie_le
  // L'instant de l'affichage : la garantie ne se termine pas pendant qu'on lit l'écran.
  const [maintenant] = useState(() => Date.now())
  const couvert = finGarantie !== null && Date.parse(finGarantie) > maintenant
  const enCours = retours.some((r) => r.statut === 'signale' || r.statut === 'planifie')

  return (
    <Carte className="space-y-4">
      <div className="flex items-start gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
          <ShieldCheck className="size-6" aria-hidden />
        </span>
        <div className="space-y-1 pt-0.5 text-sm">
          {intervention.validee_le && (
            <p className="font-semibold">
              Travaux validés le {formaterDateHeure(intervention.validee_le)}
              {intervention.mode_validation && ` ${VALIDATIONS[intervention.mode_validation]}`}.
            </p>
          )}
          {finGarantie && (
            <p className="text-muted-foreground">
              {couvert ? 'Garantie jusqu’au ' : 'Garantie terminée le '}
              {formaterDateHeure(finGarantie)}
            </p>
          )}
        </div>
      </div>

      {retours.length > 0 && (
        <ul className="space-y-2">
          {retours.map((r) => (
            <li key={r.id} className="space-y-1 rounded-2xl bg-muted/60 p-4 text-sm">
              <p className="font-semibold">{STATUTS_RETOUR[r.statut]}</p>
              <p className="whitespace-pre-wrap">{r.description}</p>
              <p className="text-xs text-muted-foreground">
                Signalée le {formaterDateHeure(r.signale_le)}
                {r.creneau_debut &&
                  r.creneau_fin &&
                  ` · retour prévu ${formaterCreneau(r.creneau_debut, r.creneau_fin)}`}
              </p>
              {r.motif_refus && <p className="text-xs">Motif : {r.motif_refus}</p>}
            </li>
          ))}
        </ul>
      )}

      {couvert &&
        !enCours &&
        (ouvert ? (
          <div className="space-y-3">
            <ZoneTexte
              libelle="Qu’est-ce qui ne va plus ?"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            {signalement.isError && <Alerte>{messageErreur(signalement.error)}</Alerte>}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Bouton onClick={() => signalement.mutate()} disabled={!description.trim() || signalement.isPending}>
                Signaler la panne
              </Bouton>
              <Bouton variante="discret" onClick={() => setOuvert(false)}>
                Annuler
              </Bouton>
            </div>
          </div>
        ) : (
          <Bouton taille="petite" variante="contour" onClick={() => setOuvert(true)}>
            La panne est revenue
          </Bouton>
        ))}
    </Carte>
  )
}

export function SectionTravaux({ demandeId, statut }: { demandeId: string; statut: Statut }) {
  const avecTravaux = STATUTS_AVEC_TRAVAUX.has(statut)
  const { data: intervention, error } = useQuery({ ...requeteIntervention(demandeId), enabled: avecTravaux })
  if (!avecTravaux) return null
  if (!intervention) return error ? <Alerte>{messageErreur(error)}</Alerte> : <Chargement lignes={1} />

  return (
    <Rubrique titre={statut === 'AFFECTEE' ? 'Votre réparateur' : 'Les travaux'}>
      {statut === 'AFFECTEE' && <SuiviEnDirect demandeId={demandeId} nom={intervention.reparateur_nom} />}
      <QuiVient demandeId={demandeId} intervention={intervention} />
      {statut === 'PREUVES_ENVOYEES' && <AValider demandeId={demandeId} intervention={intervention} />}
      {(statut === 'AFFECTEE' || statut === 'EN_COURS') && <ProblemeAvantFin demandeId={demandeId} />}
      {statut === 'EN_LITIGE' && (
        <Alerte ton="info">Vous avez signalé un problème. BARA’CHAP examine la situation et revient vers vous.</Alerte>
      )}
      {STATUTS_SOUS_GARANTIE.has(statut) && (
        <>
          <Garantie demandeId={demandeId} intervention={intervention} />
          {intervention.photos_apres.length > 0 && (
            <Carte>
              <Photos titre="Photos après les travaux" pieces={intervention.photos_apres} />
            </Carte>
          )}
        </>
      )}
    </Rubrique>
  )
}
