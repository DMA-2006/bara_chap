/**
 * Programmer le réparateur : une fois le devis accepté et l'acompte reçu.
 *
 * Avant le bouton, la liste de ce que le back exige (acompte, lieu et contact, réparateur
 * validé avec sa photo, créneau à venir) : l'équipe voit ce qui bloque au lieu d'un refus.
 * Après : le réparateur programmé, le créneau à changer, ou le réparateur à remplacer.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDots, CheckCircle, CircleDashed } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'

import { CLE_DEMANDES } from '@/api/demandes'
import {
  affecter,
  changerCreneau,
  type DemandeInterne,
  type Devis,
  desaffecter,
  envoyerPhotoReparateur,
  type Intervention,
  type Offre,
  requeteInterventions,
  requetePaiements,
  requeteReparateur,
  verseParLeClient,
} from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { ETATS_MISSION } from '@/api/reparateur'
import type { Role } from '@/api/types'
import { Avatar } from '@/composants/Avatar'
import { BoutonPhotos } from '@/composants/BoutonPhotos'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, Rubrique } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { creneauParDefaut, creneauValide, depuisCreneau, type SaisieCreneau, versCreneau } from '@/lib/creneau'
import { formaterCreneau, formaterDateHeure, formaterFcfa } from '@/lib/formats'
import { cn } from '@/lib/utils'

import { ChampsCreneau } from './ChampsCreneau'

function Condition({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li
      className={cn(
        'flex items-start gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium',
        ok ? 'bg-succes/12 text-succes-fonce' : 'bg-attention/18 text-attention-fonce',
      )}
    >
      {ok ? (
        <CheckCircle className="mt-0.5 size-4 shrink-0 text-succes" weight="fill" aria-label="Prêt" />
      ) : (
        <CircleDashed className="mt-0.5 size-4 shrink-0 text-attention-fonce" aria-label="Manquant" />
      )}
      <span>{children}</span>
    </li>
  )
}

function useRelire() {
  const clientRequetes = useQueryClient()
  return () =>
    Promise.all([
      clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES }),
      clientRequetes.invalidateQueries({ queryKey: ['reparateurs'] }),
    ])
}

/** La demande est acceptée : vérifier, choisir le créneau, affecter. */
function Affecter({
  demande,
  offres,
  devis,
  role,
}: {
  demande: DemandeInterne
  offres: Offre[]
  devis: Devis[]
  role: Role
}) {
  const relire = useRelire()
  const { data: paiements = [] } = useQuery(requetePaiements(demande.id))
  const retenue = offres.find((o) => o.type === 'initial' && o.statut === 'retenue')
  // Après un remplacement, il n'y a plus d'offre retenue : on choisit parmi celles chiffrées.
  const candidates = offres.filter((o) => o.type === 'initial' && o.statut === 'proposee')
  const [offreChoisie, setOffreChoisie] = useState<string>()
  const offre = retenue ?? candidates.find((o) => o.id === offreChoisie)
  const { data: reparateur } = useQuery({
    ...requeteReparateur(offre?.reparateur_id ?? ''),
    enabled: Boolean(offre),
  })
  const [creneau, setCreneau] = useState<SaisieCreneau>(() => creneauParDefaut())
  const [derogation, setDerogation] = useState('')

  const accord = devis.find((d) => d.type === 'initial' && d.statut === 'accepte')
  const acompteRecu = accord ? verseParLeClient(paiements) >= accord.acompte : false
  const localisee = Boolean(
    (demande.adresse || (demande.latitude !== null && demande.longitude !== null)) &&
    demande.contact_nom &&
    demande.contact_telephone,
  )
  const reparateurPret = Boolean(reparateur && reparateur.statut === 'valide' && reparateur.actif)
  const photo = Boolean(reparateur?.a_une_photo)

  const photoEnvoi = useMutation({
    mutationFn: (fichier: File) => envoyerPhotoReparateur(offre!.reparateur_id, fichier),
    onSuccess: relire,
  })
  const affectation = useMutation({
    mutationFn: () =>
      affecter(demande.id, {
        ...versCreneau(creneau),
        offre_id: retenue ? null : (offre?.id ?? null),
        derogation_motif: derogation.trim() || null,
      }),
    onSuccess: relire,
  })
  const pret = acompteRecu && localisee && reparateurPret && photo && creneauValide(creneau)

  return (
    <Carte className="space-y-5 ring-2 ring-primary/30">
      <h3 className="text-[17px] font-bold">Programmer le réparateur</h3>

      {!retenue && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Le réparateur précédent a été retiré. Choisissez un remplaçant parmi les prix reçus, ou consultez-en un
            autre.
          </p>
          {candidates.length === 0 ? (
            <p className="text-sm text-attention-fonce">Aucun prix disponible pour l’instant.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {candidates.map((o) => (
                <label
                  key={o.id}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-transparent bg-muted/60 px-4 text-sm font-semibold hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-primary-doux"
                >
                  <input
                    type="radio"
                    name="remplacant"
                    className="accent-primary"
                    checked={offreChoisie === o.id}
                    onChange={() => setOffreChoisie(o.id)}
                  />
                  {o.reparateur_nom} · {formaterFcfa(o.cout_total ?? 0)}
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      <ul className="grid gap-2 sm:grid-cols-2">
        <Condition ok={acompteRecu}>
          {acompteRecu ? 'Acompte encaissé' : 'Acompte pas encore encaissé (voir « Paiements du client »)'}
        </Condition>
        <Condition ok={localisee}>
          {localisee ? 'Lieu et contact sur place connus' : 'Le client doit indiquer le lieu et un contact sur place'}
        </Condition>
        {offre && (
          <>
            <Condition ok={reparateurPret}>
              {reparateur
                ? reparateurPret
                  ? `${reparateur.nom} : validé et actif`
                  : `${reparateur.nom} n’est pas validé et actif`
                : 'Vérification du réparateur…'}
            </Condition>
            <Condition ok={photo}>
              {photo ? 'Photo du réparateur présente (le client la verra)' : 'Photo du réparateur manquante'}
            </Condition>
          </>
        )}
      </ul>

      {offre && reparateur && !photo && role === 'admin' && (
        <div className="space-y-2">
          <BoutonPhotos multiple={false} surPhotos={([fichier]) => fichier && photoEnvoi.mutate(fichier)}>
            {photoEnvoi.isPending ? 'Envoi…' : `Ajouter la photo de ${reparateur.nom}`}
          </BoutonPhotos>
          {photoEnvoi.isError && <Alerte>{messageErreur(photoEnvoi.error)}</Alerte>}
        </div>
      )}
      {offre && reparateur && !photo && role !== 'admin' && (
        <p className="text-sm text-muted-foreground">Un administrateur doit ajouter la photo du réparateur.</p>
      )}

      <ChampsCreneau valeur={creneau} surChangement={setCreneau} />
      {!creneauValide(creneau) && <p className="text-sm font-medium text-destructive">Ce créneau est déjà passé.</p>}

      {!retenue && role === 'admin' && offre && (
        <Champ
          libelle="Motif de dérogation (si ce remplaçant coûte plus que prévu)"
          aide="Laissez vide si la marge reste suffisante."
          maxLength={500}
          value={derogation}
          onChange={(e) => setDerogation(e.target.value)}
        />
      )}

      {affectation.isError && <Alerte>{messageErreur(affectation.error)}</Alerte>}
      <Bouton
        className="h-auto min-h-12 w-full whitespace-normal py-3 sm:w-auto"
        onClick={() => affectation.mutate()}
        disabled={!offre || !pret || affectation.isPending}
      >
        {affectation.isPending
          ? 'Affectation…'
          : offre
            ? `Affecter ${offre.reparateur_nom} · ${formaterCreneau(versCreneau(creneau).creneau_debut, versCreneau(creneau).creneau_fin)}`
            : 'Affecter'}
      </Bouton>
    </Carte>
  )
}

/** Le réparateur est programmé : changer le créneau ou le remplacer, tant que les travaux n'ont pas commencé. */
function Programme({ demandeId, intervention }: { demandeId: string; intervention: Intervention }) {
  const relire = useRelire()
  const [action, setAction] = useState<'creneau' | 'retrait'>()
  const [creneau, setCreneau] = useState(() => depuisCreneau(intervention.creneau_debut, intervention.creneau_fin))
  const [motif, setMotif] = useState('')
  const changement = useMutation({
    mutationFn: () => changerCreneau(demandeId, versCreneau(creneau)),
    onSuccess: async () => {
      await relire()
      setAction(undefined)
    },
  })
  const retrait = useMutation({ mutationFn: () => desaffecter(demandeId, motif.trim()), onSuccess: relire })
  const modifiable = intervention.etat === 'affectee'

  return (
    <Carte className="space-y-4">
      <div className="flex items-center gap-3">
        <Avatar nom={intervention.reparateur_nom} className="size-12" />
        <h3 className="min-w-0 flex-1 truncate font-bold">{intervention.reparateur_nom}</h3>
        <span className="whitespace-nowrap rounded-full bg-info/12 px-2.5 py-1 text-xs font-semibold text-info-fonce">
          {ETATS_MISSION[intervention.etat]}
        </span>
      </div>
      <p className="flex items-center gap-2.5 rounded-2xl bg-muted/60 px-4 py-3 text-[15px] font-bold">
        <CalendarDots className="size-5 shrink-0 text-primary" aria-hidden />
        {formaterCreneau(intervention.creneau_debut, intervention.creneau_fin)}
      </p>
      <p className="text-xs text-muted-foreground">
        Affecté le {formaterDateHeure(intervention.affectee_le)} · coût réparateur{' '}
        {formaterFcfa(intervention.cout_total)}
        {intervention.derogation_motif && ` · dérogation : ${intervention.derogation_motif}`}
      </p>

      {modifiable && !action && (
        <div className="flex flex-wrap gap-2">
          <Bouton taille="petite" variante="contour" onClick={() => setAction('creneau')}>
            Changer le créneau
          </Bouton>
          <Bouton taille="petite" variante="discret" onClick={() => setAction('retrait')}>
            Remplacer le réparateur
          </Bouton>
        </div>
      )}

      {action === 'creneau' && (
        <div className="space-y-3 border-t pt-4">
          <ChampsCreneau valeur={creneau} surChangement={setCreneau} />
          {changement.isError && <Alerte>{messageErreur(changement.error)}</Alerte>}
          <div className="flex gap-2">
            <Bouton
              taille="petite"
              onClick={() => changement.mutate()}
              disabled={!creneauValide(creneau) || changement.isPending}
            >
              Enregistrer le créneau
            </Bouton>
            <Bouton taille="petite" variante="discret" onClick={() => setAction(undefined)}>
              Annuler
            </Bouton>
          </div>
        </div>
      )}

      {action === 'retrait' && (
        <div className="space-y-3 border-t pt-4">
          <p className="text-sm text-muted-foreground">
            Le réparateur perd l’accès au dossier et ses prix sont écartés. Vous choisirez ensuite un remplaçant.
          </p>
          <Champ
            libelle="Motif (désistement, absence…)"
            maxLength={500}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />
          {retrait.isError && <Alerte>{messageErreur(retrait.error)}</Alerte>}
          <div className="flex gap-2">
            <Bouton
              taille="petite"
              variante="danger"
              onClick={() => retrait.mutate()}
              disabled={!motif.trim() || retrait.isPending}
            >
              Retirer le réparateur
            </Bouton>
            <Bouton taille="petite" variante="discret" onClick={() => setAction(undefined)}>
              Annuler
            </Bouton>
          </div>
        </div>
      )}
    </Carte>
  )
}

export function SectionAffectation({
  demande,
  offres,
  devis,
  role,
}: {
  demande: DemandeInterne
  offres: Offre[]
  devis: Devis[]
  role: Role
}) {
  const { data: interventions = [] } = useQuery(requeteInterventions(demande.id))
  const active = interventions.find((i) => i.annulee_le === null)
  const retirees = interventions.filter((i) => i.annulee_le !== null)
  if (demande.statut !== 'ACCEPTEE' && !active && retirees.length === 0) return null

  return (
    <Rubrique titre="Intervention">
      {demande.statut === 'ACCEPTEE' && <Affecter demande={demande} offres={offres} devis={devis} role={role} />}
      {active && <Programme key={active.id} demandeId={demande.id} intervention={active} />}
      {retirees.length > 0 && (
        <ul className="space-y-1 px-1 text-sm text-muted-foreground">
          {retirees.map((i) => (
            <li key={i.id}>
              {i.reparateur_nom} retiré le {formaterDateHeure(i.annulee_le!)} : {i.annulation_motif}
            </li>
          ))}
        </ul>
      )}
    </Rubrique>
  )
}
