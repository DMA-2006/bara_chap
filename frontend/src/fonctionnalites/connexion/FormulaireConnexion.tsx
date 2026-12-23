/** Connexion par adresse e-mail et mot de passe (POST /auth/connexion). */
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { api, exiger } from '@/api/client'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { ChampMotDePasse } from '@/composants/ui/champ-mot-de-passe'
import { champCourriel } from '@/lib/validation'

import { BoutonGoogleConnexion } from './BoutonGoogle'
import { classesGrandChamp } from './styles'

const schema = z.object({
  email: champCourriel,
  // Pas de règle de forme : un mot de passe existant se saisit tel quel.
  mot_de_passe: z.string().min(1, { error: 'Saisissez votre mot de passe' }),
})

export function FormulaireConnexion({
  onConnecte,
  lienMotDePasseOublie,
}: {
  onConnecte: (jeton: string) => Promise<void>
  /** Affiché sous le mot de passe. */
  lienMotDePasseOublie?: ReactNode
}) {
  const formulaire = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', mot_de_passe: '' } })
  const connexion = useMutation({
    mutationFn: (identifiants: z.output<typeof schema>) =>
      exiger(api.POST('/api/v1/auth/connexion', { body: identifiants })),
  })

  const soumettre = formulaire.handleSubmit(async (identifiants) => {
    const reponse = await connexion.mutateAsync(identifiants)
    await onConnecte(reponse.jeton)
  })
  const erreurs = formulaire.formState.errors

  return (
    <div className="space-y-5">
      <BoutonGoogleConnexion onConnecte={onConnecte} />
      <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-5">
        <Champ
          libelle="Adresse e-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="vous@exemple.ci"
          className={classesGrandChamp}
          erreur={erreurs.email?.message}
          {...formulaire.register('email')}
        />
        <div className="space-y-2">
          <ChampMotDePasse
            libelle="Mot de passe"
            autoComplete="current-password"
            className={classesGrandChamp}
            erreur={erreurs.mot_de_passe?.message}
            {...formulaire.register('mot_de_passe')}
          />
          {lienMotDePasseOublie && <div className="text-right text-sm">{lienMotDePasseOublie}</div>}
        </div>
        {connexion.isError && <Alerte>{messageErreur(connexion.error)}</Alerte>}
        <Bouton type="submit" taille="grande" className="w-full" disabled={connexion.isPending}>
          {connexion.isPending ? 'Connexion…' : 'Se connecter'}
        </Bouton>
      </form>
    </div>
  )
}
