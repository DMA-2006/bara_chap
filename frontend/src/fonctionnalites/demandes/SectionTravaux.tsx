/**
 * Les travaux, côté client : qui vient et quand, puis les preuves à vérifier.
 *
 * Valider démarre la garantie et déclenche le paiement du réparateur : on fait confirmer.
 * Sans réponse avant l'échéance, le back valide seul ; l'écran le dit. Un problème ouvre un
 * litige que BARA'CHAP tranche ; après validation, c'est la garantie qui prend le relais.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, ShieldCheck, UserRound } from 'lucide-react'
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
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { useAdresseLocale } from '@/lib/apercu'
import { formaterCreneau, formaterDateHeure } from '@/lib/formats'

import { VignettePiece } from './VignettePiece'

function useRelire() {
  const clientRequetes = useQueryClient()
  return () => clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES })
}

function PhotoReparateur({ demandeId, presente }: { demandeId: string; presente: boolean }) {
  const { data } = useQuery({ ...requetePhotoReparateur(demandeId), enabled: presente })
  const adresse = useAdresseLocale(data)
  return (
    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted">
      {adresse ? (
        <img src={adresse} alt="Photo du réparateur" className="size-full object-cover" />
      ) : (
        <UserRound className="size-7 text-muted-foreground" aria-hidden />
      )}
    </div>
  )
}

/** Qui vient et quand : la photo sert à reconnaître la personne attendue. */
function QuiVient({ demandeId, intervention }: { demandeId: string; intervention: InterventionClient }) {
  return (
    <div className="flex items-center gap-4 rounded-lg border bg-background p-4">
      <PhotoReparateur demandeId={demandeId} presente={intervention.a_une_photo} />
      <div className="space-y-1">
        <p className="font-semibold">{intervention.reparateur_nom}</p>
        <p className="flex items-center gap-1.5 text-sm">
          <CalendarClock className="size-4 text-muted-foreground" aria-hidden />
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
  )
}

function Photos({ titre, pieces }: { titre: string; pieces: InterventionClient['photos_avant'] }) {
  if (pieces.length === 0) return null
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{titre}</h3>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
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
      <div className="flex flex-wrap gap-2">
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
    <div className="space-y-4 rounded-lg border-2 border-primary bg-background p-4">
      <div className="space-y-1">
        <h3 className="font-semibold">Le travail est-il bien fait ?</h3>
        <p className="text-sm text-muted-foreground">
          Vérifiez sur place et sur les photos du réparateur.
          {intervention.validation_auto_le &&
            ` Sans réponse de votre part avant le ${formaterDateHeure(intervention.validation_auto_le)}, le travail sera considéré comme accepté.`}
        </p>
      </div>
      <Photos titre="Avant" pieces={intervention.photos_avant} />
      <Photos titre="Après" pieces={intervention.photos_apres} />

      {etape === 'choix' && (
        <div className="flex flex-wrap gap-2">
          <Bouton onClick={() => setEtape('accord')}>Valider les travaux</Bouton>
          <Bouton variante="contour" onClick={() => setEtape('probleme')}>
            Signaler un problème
          </Bouton>
        </div>
      )}
      {etape === 'accord' && (
        <div className="space-y-3 rounded-md bg-muted/60 p-3">
          <p className="text-sm">
            En validant, vous confirmez que le travail est fait. La garantie commence et le réparateur est payé. Une
            panne qui revient ensuite se signale au titre de la garantie.
          </p>
          {validation.isError && <Alerte>{messageErreur(validation.error)}</Alerte>}
          <div className="flex flex-wrap gap-2">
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
    </div>
  )
}

/** Avant ou pendant les travaux : un problème se signale aussi (réparateur absent…). */
function ProblemeAvantFin({ demandeId }: { demandeId: string }) {
  const [ouvert, setOuvert] = useState(false)
  return ouvert ? (
    <div className="rounded-lg border bg-background p-4">
      <SignalerProbleme demandeId={demandeId} surAnnulation={() => setOuvert(false)} />
    </div>
  ) : (
    <Bouton taille="petite" variante="discret" onClick={() => setOuvert(true)}>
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
    <div className="space-y-3 rounded-lg border bg-background p-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
        <div className="space-y-1 text-sm">
          {intervention.validee_le && (
            <p>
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
            <li key={r.id} className="rounded-md bg-muted/60 p-3 text-sm">
              <p className="font-medium">{STATUTS_RETOUR[r.statut]}</p>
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
            <div className="flex flex-wrap gap-2">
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
    </div>
  )
}

export function SectionTravaux({ demandeId, statut }: { demandeId: string; statut: Statut }) {
  const avecTravaux = STATUTS_AVEC_TRAVAUX.has(statut)
  const { data: intervention, error } = useQuery({ ...requeteIntervention(demandeId), enabled: avecTravaux })
  if (!avecTravaux) return null
  if (!intervention) return error ? <Alerte>{messageErreur(error)}</Alerte> : null

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{statut === 'AFFECTEE' ? 'Votre réparateur' : 'Les travaux'}</h2>
      <QuiVient demandeId={demandeId} intervention={intervention} />
      {statut === 'PREUVES_ENVOYEES' && <AValider demandeId={demandeId} intervention={intervention} />}
      {(statut === 'AFFECTEE' || statut === 'EN_COURS') && <ProblemeAvantFin demandeId={demandeId} />}
      {statut === 'EN_LITIGE' && (
        <Alerte ton="info">Vous avez signalé un problème. BARA’CHAP examine la situation et revient vers vous.</Alerte>
      )}
      {STATUTS_SOUS_GARANTIE.has(statut) && (
        <>
          <Garantie demandeId={demandeId} intervention={intervention} />
          <Photos titre="Photos après les travaux" pieces={intervention.photos_apres} />
        </>
      )}
    </section>
  )
}
