/**
 * Mot de passe oublié : un code part par e-mail (POST /auth/code), puis le code et le
 * nouveau mot de passe ensemble (POST /auth/mot-de-passe). Les autres appareils sont déconnectés.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { api, exiger } from '@/api/client'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { champCourriel, champsNouveauMotDePasse, confirmationIdentique, ERREUR_CONFIRMATION } from '@/lib/validation'

import { ChoixMotDePasse } from './ChoixMotDePasse'
import { champCode, useEnvoiCode } from './code'
import { CodeEnvoye, RenvoiCode } from './code-par-courriel'
import { classesChampCode, classesGrandChamp } from './styles'

export function FormulaireMotDePasseOublie({ onConnecte }: { onConnecte: (jeton: string) => Promise<void> }) {
  const [email, setEmail] = useState<string | null>(null)
  return email === null ? (
    <EtapeCourriel onCodeEnvoye={setEmail} />
  ) : (
    <EtapeNouveauMotDePasse email={email} onConnecte={onConnecte} onChangerAdresse={() => setEmail(null)} />
  )
}

const schemaCourriel = z.object({ email: champCourriel })

function EtapeCourriel({ onCodeEnvoye }: { onCodeEnvoye: (email: string) => void }) {
  const formulaire = useForm({ resolver: zodResolver(schemaCourriel), defaultValues: { email: '' } })
  const envoi = useEnvoiCode()
  const soumettre = formulaire.handleSubmit(async ({ email }) => {
    await envoi.mutateAsync(email)
    onCodeEnvoye(email)
  })

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <p className="text-[15px] text-muted-foreground">L’adresse de votre compte : on vous y envoie un code.</p>
      <Champ
        libelle="Adresse e-mail"
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder="vous@exemple.ci"
        className={classesGrandChamp}
        erreur={formulaire.formState.errors.email?.message}
        {...formulaire.register('email')}
      />
      {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
      <Bouton type="submit" taille="grande" className="w-full" disabled={envoi.isPending}>
        {envoi.isPending ? 'Envoi…' : 'Recevoir un code'}
      </Bouton>
    </form>
  )
}

const schemaNouveau = z
  .object({ code: champCode, ...champsNouveauMotDePasse })
  .refine(confirmationIdentique, ERREUR_CONFIRMATION)

function EtapeNouveauMotDePasse({
  email,
  onConnecte,
  onChangerAdresse,
}: {
  email: string
  onConnecte: (jeton: string) => Promise<void>
  onChangerAdresse: () => void
}) {
  const formulaire = useForm<z.input<typeof schemaNouveau>, unknown, z.output<typeof schemaNouveau>>({
    resolver: zodResolver(schemaNouveau),
    defaultValues: { code: '', mot_de_passe: '', confirmation: '' },
  })
  const changement = useMutation({
    mutationFn: ({ code, mot_de_passe }: z.output<typeof schemaNouveau>) =>
      exiger(api.POST('/api/v1/auth/mot-de-passe', { body: { email, code, mot_de_passe } })),
  })
  const soumettre = formulaire.handleSubmit(async (saisie) => {
    const reponse = await changement.mutateAsync(saisie)
    await onConnecte(reponse.jeton)
  })
  const erreurs = formulaire.formState.errors

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <CodeEnvoye email={email} />
      <Champ
        libelle="Code reçu"
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={6}
        placeholder="••••••"
        className={classesChampCode}
        erreur={erreurs.code?.message}
        {...formulaire.register('code')}
      />
      <ChoixMotDePasse register={formulaire.register} erreurs={erreurs} libelle="Nouveau mot de passe" />
      {changement.isError && <Alerte>{messageErreur(changement.error)}</Alerte>}
      <Bouton type="submit" taille="grande" className="w-full" disabled={changement.isPending}>
        {changement.isPending ? 'Enregistrement…' : 'Enregistrer et me connecter'}
      </Bouton>
      <RenvoiCode email={email} />
      <Bouton variante="discret" className="w-full" onClick={onChangerAdresse}>
        Changer d’adresse e-mail
      </Bouton>
    </form>
  )
}
