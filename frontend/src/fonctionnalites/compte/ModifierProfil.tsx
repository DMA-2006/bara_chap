/** Nom et téléphone du compte (PATCH /moi). L'e-mail, lui, ne change pas. */
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ErreurApi, messageErreur } from '@/api/erreurs'
import { modifierCompte } from '@/api/moi'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { formaterTelephone } from '@/lib/formats'
import { champTelephone, champTexte, normaliserTelephone } from '@/lib/validation'

import { useMonCompte, useRafraichirCompte } from './donnees'

const schema = z.object({
  nom: champTexte(120, 'Le nom'),
  telephone: champTelephone.transform((valeur) => normaliserTelephone(valeur) ?? valeur),
})

export function ModifierProfil() {
  const moi = useMonCompte()
  const rafraichir = useRafraichirCompte()
  const naviguer = useNavigate()
  const formulaire = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { nom: moi.utilisateur.nom, telephone: formaterTelephone(moi.utilisateur.telephone) },
  })
  const envoi = useMutation({
    mutationFn: modifierCompte,
    onSuccess: async () => {
      await rafraichir()
      await naviguer({ to: '/compte' })
    },
  })
  const soumettre = formulaire.handleSubmit((saisie) => envoi.mutate(saisie))
  const erreurs = formulaire.formState.errors
  const champs = envoi.error instanceof ErreurApi ? envoi.error.champs : {}

  return (
    <div className="max-w-2xl space-y-6">
      <EnTetePage
        titre="Mon profil"
        sousTitre="Votre nom et votre numéro."
        retour={{ to: '/compte', libelle: 'Mon compte' }}
      />
      <Carte>
        <form onSubmit={(e) => void soumettre(e)} noValidate className="space-y-5">
          <Champ
            libelle="Nom"
            autoComplete="name"
            erreur={erreurs.nom?.message ?? champs.nom}
            {...formulaire.register('nom')}
          />
          <Champ
            libelle="Téléphone mobile"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            erreur={erreurs.telephone?.message ?? champs.telephone}
            {...formulaire.register('telephone')}
          />
          <p className="text-[13px] text-muted-foreground">
            E-mail : <span className="font-semibold text-foreground">{moi.utilisateur.email}</span> (ne se change pas).
          </p>
          {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
          <Bouton type="submit" taille="grande" className="w-full" disabled={envoi.isPending}>
            {envoi.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </Bouton>
        </form>
      </Carte>
    </div>
  )
}
