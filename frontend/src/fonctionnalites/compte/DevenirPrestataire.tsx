/**
 * Un client active « Proposer mes services » (POST /moi/prestataire) : ses services, ses
 * zones, son numéro Mobile Money. Son dossier (photo, pièce d'identité, preuves, référence)
 * se complète ensuite dans l'espace prestataire, comme pour une inscription.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { IdentificationCard, SealCheck, Wrench } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'

import type { Metier } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { devenirPrestataire } from '@/api/moi'
import type { Commune } from '@/api/types'
import { TuileIcone } from '@/composants/TuileIcone'
import { ChoixOperateur } from '@/composants/Operateurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { formaterTelephone } from '@/lib/formats'
import { ChoixCommunes, GrilleServices } from '@/fonctionnalites/connexion/EtapesInscription'
import { normaliserTelephone } from '@/lib/validation'

import { useMonCompte, useRafraichirCompte } from './donnees'

const schema = z
  .object({
    metiers: z.array(z.custom<Metier>()).min(1, { error: 'Choisissez au moins un service' }),
    communes: z.array(z.custom<Commune>()).min(1, { error: 'Choisissez au moins une ville ou commune' }),
    numero_paiement: z.string().trim(),
    moyen_paiement: z.enum(['wave', 'orange_money', 'mtn_money', 'moov_money']).nullable(),
  })
  .refine((saisie) => !saisie.numero_paiement || normaliserTelephone(saisie.numero_paiement) !== null, {
    path: ['numero_paiement'],
    error: 'Numéro Mobile Money ivoirien attendu, par exemple 07 00 00 00 00',
  })
  // Vide : le back paie sur le téléphone du compte.
  .transform(({ numero_paiement, ...reste }) => ({
    ...reste,
    numero_paiement: numero_paiement ? normaliserTelephone(numero_paiement) : null,
  }))

const ETAPES = [
  { icone: Wrench, teinte: 'orange', texte: 'Vos services et vos zones' },
  { icone: IdentificationCard, teinte: 'violet', texte: 'Votre dossier' },
  { icone: SealCheck, teinte: 'vert', texte: 'BARA’CHAP valide' },
] as const

export function DevenirPrestataire() {
  const moi = useMonCompte()
  const rafraichir = useRafraichirCompte()
  const naviguer = useNavigate()
  const formulaire = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      metiers: [],
      communes: moi.entreprise ? [moi.entreprise.commune] : [],
      numero_paiement: '',
      moyen_paiement: null,
    },
  })
  const envoi = useMutation({
    mutationFn: devenirPrestataire,
    onSuccess: async () => {
      await rafraichir()
      // L'espace prestataire montre le dossier à compléter tant qu'il n'est pas validé.
      await naviguer({ to: '/reparateur/inscription' })
    },
  })
  const soumettre = formulaire.handleSubmit((saisie) => envoi.mutate(saisie))
  const erreurs = formulaire.formState.errors

  return (
    <div className="max-w-3xl space-y-6">
      <EnTetePage
        titre="Devenir prestataire"
        sousTitre="Gardez votre compte, gagnez des clients."
        retour={{ to: '/compte', libelle: 'Mon compte' }}
      />
      <ol className="grid gap-3 sm:grid-cols-3">
        {ETAPES.map(({ icone, teinte, texte }, i) => (
          <li
            key={texte}
            className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-carte sm:flex-col sm:items-start"
          >
            <TuileIcone icone={icone} teinte={teinte} taille="md" />
            <span className="text-[15px] leading-snug font-semibold">
              <span className="text-primary tabular-nums">{i + 1}.</span> {texte}
            </span>
          </li>
        ))}
      </ol>
      <Carte>
        <form onSubmit={(e) => void soumettre(e)} noValidate className="space-y-6">
          <Controller
            control={formulaire.control}
            name="metiers"
            render={({ field }) => (
              <GrilleServices valeurs={field.value} surChangement={field.onChange} erreur={erreurs.metiers?.message} />
            )}
          />
          <Controller
            control={formulaire.control}
            name="communes"
            render={({ field }) => (
              <ChoixCommunes valeurs={field.value} surChangement={field.onChange} erreur={erreurs.communes?.message} />
            )}
          />
          <Controller
            control={formulaire.control}
            name="moyen_paiement"
            render={({ field }) => <ChoixOperateur valeur={field.value} surChoix={field.onChange} />}
          />
          <Champ
            libelle="Numéro Mobile Money pour vos paiements"
            type="tel"
            inputMode="tel"
            placeholder={formaterTelephone(moi.utilisateur.telephone)}
            aide="Vide : payé sur votre téléphone."
            erreur={erreurs.numero_paiement?.message}
            {...formulaire.register('numero_paiement')}
          />
          {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
          <Bouton type="submit" taille="grande" className="w-full" disabled={envoi.isPending}>
            {envoi.isPending ? 'Activation…' : 'Proposer mes services'}
          </Bouton>
        </form>
      </Carte>
    </div>
  )
}
