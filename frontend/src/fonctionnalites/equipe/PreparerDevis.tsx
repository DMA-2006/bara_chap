/**
 * Fixer le prix client à partir du prix d'un réparateur.
 *
 * Le calcul (frais, marge, acompte, minimum) est fait par le serveur à chaque saisie :
 * le front n'a pas de règle de marge en double. Sous la marge minimale, seul un
 * administrateur peut envoyer, avec un motif.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle } from '@phosphor-icons/react'
import { useState } from 'react'

import { CLE_DEMANDES } from '@/api/demandes'
import { envoyerDevis, type Offre, pourcentage, requeteSimulation } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import type { Role } from '@/api/types'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { useValeurDifferee } from '@/lib/differe'
import { formaterFcfa } from '@/lib/formats'
import { cn } from '@/lib/utils'

const MONTANT_MAX = 100_000_000

function lirePrix(saisie: string): number | undefined {
  const nombre = Number(saisie.replace(/\s/g, ''))
  return Number.isInteger(nombre) && nombre >= 1 && nombre <= MONTANT_MAX ? nombre : undefined
}

function Ligne({ libelle, valeur, fort }: { libelle: string; valeur: string; fort?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className={cn('text-muted-foreground', fort && 'font-semibold text-foreground')}>{libelle}</dt>
      <dd className={cn('text-right font-medium tabular-nums', fort && 'text-base font-extrabold text-primary')}>
        {valeur}
      </dd>
    </div>
  )
}

export function PreparerDevis({
  demandeId,
  offre,
  role,
  surFin,
}: {
  demandeId: string
  offre: Offre
  role: Role
  surFin: () => void
}) {
  const clientRequetes = useQueryClient()
  const [saisie, setSaisie] = useState(offre.prix_client_minimum ? String(offre.prix_client_minimum) : '')
  const [objet, setObjet] = useState('')
  const [derogation, setDerogation] = useState('')
  const prix = lirePrix(saisie)
  const prixCalcule = useValeurDifferee(prix)
  const {
    data: simulation,
    error: erreurSimulation,
    isFetching,
  } = useQuery(requeteSimulation(demandeId, offre.id, prixCalcule))

  // Les chiffres affichés correspondent-ils au prix saisi ?
  const actuelle = simulation?.prix_client === prix && !isFetching ? simulation : undefined
  const aJour = actuelle !== undefined
  const sousLeMinimum = actuelle?.respecte_le_minimum === false
  const complement = offre.type === 'complementaire'
  const admin = role === 'admin'

  const envoi = useMutation({
    mutationFn: () =>
      envoyerDevis(demandeId, {
        offre_id: offre.id,
        prix_client: prix!,
        objet: objet.trim() || null,
        derogation_motif: sousLeMinimum ? derogation.trim() : null,
      }),
    onSuccess: async () => {
      await clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES })
      surFin()
    },
  })

  const peutEnvoyer =
    aJour &&
    !envoi.isPending &&
    (!complement || objet.trim() !== '') &&
    (!sousLeMinimum || (admin && derogation.trim() !== ''))

  return (
    <Carte className="space-y-6 ring-2 ring-primary/30">
      <div className="space-y-1">
        <h3 className="text-[17px] font-bold">Devis à partir de l’offre de {offre.reparateur_nom}</h3>
        {simulation && (
          <p className="text-sm text-muted-foreground">
            Fourchette conseillée : {formaterFcfa(simulation.prix_cible_bas)} à{' '}
            {formaterFcfa(simulation.prix_cible_haut)} · minimum {formaterFcfa(simulation.prix_minimum)}
          </p>
        )}
      </div>

      <div className="space-y-3">
        <Champ
          libelle="Prix client (F CFA)"
          inputMode="numeric"
          className="text-lg font-bold tabular-nums"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          erreur={saisie && prix === undefined ? 'Un montant entier en F CFA' : undefined}
        />
        {simulation && (
          <div className="flex flex-wrap gap-2">
            <Bouton taille="petite" variante="doux" onClick={() => setSaisie(String(simulation.prix_minimum))}>
              Minimum
            </Bouton>
            <Bouton
              taille="petite"
              variante="doux"
              onClick={() =>
                setSaisie(String(Math.round((simulation.prix_cible_bas + simulation.prix_cible_haut) / 2 / 500) * 500))
              }
            >
              Milieu de la fourchette
            </Bouton>
          </div>
        )}
      </div>

      {simulation && (
        <dl
          className={cn(
            'divide-y divide-border/70 rounded-2xl bg-muted/60 px-4 text-sm transition-opacity',
            !aJour && 'opacity-60',
          )}
        >
          <Ligne libelle="Main-d’œuvre du réparateur" valeur={formaterFcfa(simulation.cout_main_oeuvre)} />
          <Ligne libelle="Matériaux" valeur={formaterFcfa(simulation.cout_materiaux)} />
          {simulation.cout_visite > 0 && (
            <Ligne libelle="Visite de diagnostic" valeur={formaterFcfa(simulation.cout_visite)} />
          )}
          {simulation.frais != null && <Ligne libelle="Frais de paiement" valeur={formaterFcfa(simulation.frais)} />}
          {simulation.marge != null && simulation.taux_marge != null && (
            <Ligne
              libelle="Marge BARA’CHAP"
              valeur={`${formaterFcfa(simulation.marge)} · ${pourcentage(simulation.taux_marge)}`}
              fort
            />
          )}
          {simulation.acompte != null && (
            <Ligne libelle="Acompte demandé au client" valeur={formaterFcfa(simulation.acompte)} />
          )}
        </dl>
      )}

      {actuelle &&
        (actuelle.respecte_le_minimum ? (
          <p
            className={cn(
              'flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium',
              actuelle.dans_la_cible ? 'bg-succes/12 text-succes-fonce' : 'bg-attention/18 text-attention-fonce',
            )}
          >
            <CheckCircle className="size-4 shrink-0" aria-hidden />
            {actuelle.dans_la_cible
              ? 'Marge dans la fourchette visée.'
              : 'Marge suffisante, hors de la fourchette visée.'}
          </p>
        ) : (
          <Alerte>
            Marge sous le minimum : prix minimal {formaterFcfa(actuelle.prix_minimum)}.
            {!admin && ' Seul un administrateur peut déroger.'}
          </Alerte>
        ))}
      {erreurSimulation && <Alerte>{messageErreur(erreurSimulation)}</Alerte>}

      {sousLeMinimum && admin && (
        <ZoneTexte
          libelle="Motif de la dérogation"
          rows={2}
          maxLength={500}
          value={derogation}
          onChange={(e) => setDerogation(e.target.value)}
        />
      )}

      <ZoneTexte
        libelle={complement ? 'Travail en plus, expliqué au client' : 'Message au client (facultatif)'}
        aide="Lu par le client avec le devis."
        rows={2}
        maxLength={500}
        value={objet}
        onChange={(e) => setObjet(e.target.value)}
      />

      {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Bouton onClick={() => envoi.mutate()} disabled={!peutEnvoyer}>
          {envoi.isPending ? 'Envoi…' : prix ? `Envoyer le devis · ${formaterFcfa(prix)}` : 'Envoyer le devis'}
        </Bouton>
        <Bouton variante="discret" onClick={surFin}>
          Annuler
        </Bouton>
      </div>
    </Carte>
  )
}
