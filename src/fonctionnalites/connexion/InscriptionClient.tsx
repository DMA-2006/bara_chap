/** Fiche d'une entreprise cliente, une fois l'adresse e-mail vérifiée. */
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { api, exiger } from '@/api/client'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ, Choix } from '@/composants/ui/champ'
import {
  COMMUNES,
  champCommune,
  champsNouveauMotDePasse,
  champTelephone,
  champTexte,
  confirmationIdentique,
  ERREUR_CONFIRMATION,
  sansConfirmation,
} from '@/lib/validation'

import { ChoixMotDePasse } from './ChoixMotDePasse'

const schema = z
  .object({
    nom: champTexte(120, 'Votre nom'),
    telephone: champTelephone,
    ...champsNouveauMotDePasse,
    entreprise: z.object({
      nom: champTexte(160, "Le nom de l'entreprise"),
      commune: champCommune,
      adresse: champTexte(300, "L'adresse"),
      contact_facturation: champTexte(200, 'Le contact de facturation'),
    }),
  })
  .refine(confirmationIdentique, ERREUR_CONFIRMATION)

type Saisie = z.input<typeof schema>

export function InscriptionClient({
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
      entreprise: { nom: '', commune: '' as Saisie['entreprise']['commune'], adresse: '', contact_facturation: '' },
    },
  })
  const inscription = useMutation({
    mutationFn: (saisie: z.output<typeof schema>) =>
      exiger(
        api.POST('/api/v1/auth/inscription', {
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
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-6">
      <fieldset className="space-y-4">
        <legend className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Vous</legend>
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
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Votre entreprise
        </legend>
        <Champ
          libelle="Nom de l’entreprise"
          autoComplete="organization"
          erreur={erreurs.entreprise?.nom?.message}
          {...formulaire.register('entreprise.nom')}
        />
        <Choix
          libelle="Commune"
          options={COMMUNES}
          erreur={erreurs.entreprise?.commune?.message}
          {...formulaire.register('entreprise.commune')}
        />
        <Champ
          libelle="Adresse"
          autoComplete="street-address"
          erreur={erreurs.entreprise?.adresse?.message}
          {...formulaire.register('entreprise.adresse')}
        />
        <Champ
          libelle="Contact de facturation"
          aide="Personne ou service à qui adresser les factures"
          erreur={erreurs.entreprise?.contact_facturation?.message}
          {...formulaire.register('entreprise.contact_facturation')}
        />
      </fieldset>
      {inscription.isError && <Alerte>{messageErreur(inscription.error)}</Alerte>}
      <Bouton type="submit" className="w-full" disabled={inscription.isPending}>
        {inscription.isPending ? 'Création…' : 'Créer mon compte'}
      </Bouton>
    </form>
  )
}
