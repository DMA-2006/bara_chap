/**
 * Candidature d'un réparateur, une fois l'adresse e-mail vérifiée.
 *
 * Le compte est créé tout de suite ; les documents (photo, pièce d'identité, preuves du
 * métier) s'ajoutent ensuite depuis son espace, puis il envoie son dossier pour examen.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'

import { api, exiger } from '@/api/client'
import { METIERS, type Metier } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import type { Commune } from '@/api/types'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Cases } from '@/composants/ui/cases'
import { Champ } from '@/composants/ui/champ'
import {
  champsNouveauMotDePasse,
  champTelephone,
  champTexte,
  COMMUNES,
  confirmationIdentique,
  ERREUR_CONFIRMATION,
  sansConfirmation,
  normaliserTelephone,
} from '@/lib/validation'

import { ChoixMotDePasse } from './ChoixMotDePasse'

const schema = z
  .object({
    nom: champTexte(120, 'Votre nom'),
    telephone: champTelephone,
    ...champsNouveauMotDePasse,
    metiers: z.array(z.custom<Metier>()).min(1, { error: 'Choisissez au moins un métier' }),
    communes: z.array(z.custom<Commune>()).min(1, { error: 'Choisissez au moins une commune' }),
    numero_paiement: z.string(),
    reference_nom: champTexte(120, 'Le nom de la référence'),
    reference_telephone: champTelephone,
  })
  .refine(confirmationIdentique, ERREUR_CONFIRMATION)
  // Vide : on paie sur le numéro de téléphone.
  .transform(({ numero_paiement, ...reste }) => ({
    ...reste,
    numero_paiement: numero_paiement.trim() || reste.telephone,
  }))
  .refine((saisie) => normaliserTelephone(saisie.numero_paiement) !== null, {
    path: ['numero_paiement'],
    error: 'Numéro Mobile Money ivoirien attendu',
  })
  .refine((saisie) => normaliserTelephone(saisie.reference_telephone) !== normaliserTelephone(saisie.telephone), {
    path: ['reference_telephone'],
    error: 'La référence doit être une autre personne que vous',
  })

type Saisie = z.input<typeof schema>

export function InscriptionReparateur({
  jetonInscription,
  onConnecte,
}: {
  jetonInscription: string
  onConnecte: (jeton: string) => Promise<void>
}) {
  const formulaire = useForm<Saisie, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      nom: '',
      telephone: '',
      mot_de_passe: '',
      confirmation: '',
      metiers: [],
      communes: [],
      numero_paiement: '',
      reference_nom: '',
      reference_telephone: '',
    },
  })
  const inscription = useMutation({
    mutationFn: (saisie: z.output<typeof schema>) =>
      exiger(
        api.POST('/api/v1/auth/inscription-reparateur', {
          body: { jeton_inscription: jetonInscription, ...sansConfirmation(saisie) },
        }),
      ),
  })

  const soumettre = formulaire.handleSubmit(async (donnees) => {
    const reponse = await inscription.mutateAsync(donnees)
    await onConnecte(reponse.jeton)
  })
  const erreurs = formulaire.formState.errors

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Présentez-vous. Vous ajouterez ensuite votre photo, votre pièce d’identité et des preuves de votre métier.
      </p>
      <Champ
        libelle="Nom et prénom"
        autoComplete="name"
        erreur={erreurs.nom?.message}
        {...formulaire.register('nom')}
      />
      <Champ
        libelle="Téléphone"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        aide="Mobile ivoirien, par exemple 07 00 00 00 00"
        erreur={erreurs.telephone?.message}
        {...formulaire.register('telephone')}
      />
      <ChoixMotDePasse register={formulaire.register} erreurs={erreurs} />
      <Controller
        control={formulaire.control}
        name="metiers"
        render={({ field }) => (
          <Cases
            libelle="Vos métiers"
            options={METIERS}
            valeurs={field.value}
            surChangement={field.onChange}
            erreur={erreurs.metiers?.message}
          />
        )}
      />
      <Controller
        control={formulaire.control}
        name="communes"
        render={({ field }) => (
          <Cases
            libelle="Communes où vous intervenez"
            options={COMMUNES}
            valeurs={field.value}
            surChangement={field.onChange}
            erreur={erreurs.communes?.message}
          />
        )}
      />
      <Champ
        libelle="Numéro Mobile Money pour vos paiements"
        type="tel"
        inputMode="tel"
        aide="Laissez vide pour être payé sur votre téléphone."
        erreur={erreurs.numero_paiement?.message}
        {...formulaire.register('numero_paiement')}
      />
      <fieldset className="space-y-3 rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">Une personne qui vous recommande</legend>
        <p className="text-sm text-muted-foreground">Un ancien client ou patron. BARA’CHAP l’appellera.</p>
        <Champ libelle="Son nom" erreur={erreurs.reference_nom?.message} {...formulaire.register('reference_nom')} />
        <Champ
          libelle="Son téléphone"
          type="tel"
          inputMode="tel"
          erreur={erreurs.reference_telephone?.message}
          {...formulaire.register('reference_telephone')}
        />
      </fieldset>
      {inscription.isError && <Alerte>{messageErreur(inscription.error)}</Alerte>}
      <Bouton type="submit" className="w-full" disabled={inscription.isPending}>
        {inscription.isPending ? 'Création…' : 'Créer mon compte réparateur'}
      </Bouton>
    </form>
  )
}
