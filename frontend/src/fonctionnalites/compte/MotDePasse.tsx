/**
 * La ligne « Mot de passe » de Mon compte : une feuille pour le changer sans se déconnecter
 * (PUT /moi/mot-de-passe). L'ancien d'abord, puis le nouveau deux fois. Les autres appareils
 * sont déconnectés, celui-ci reste connecté.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { Key } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ErreurApi, messageErreur } from '@/api/erreurs'
import { CocheAnimee } from '@/composants/CocheAnimee'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { ChampMotDePasse } from '@/composants/ui/champ-mot-de-passe'
import { Feuille } from '@/composants/ui/feuille'
import { LigneListe } from '@/composants/ui/liste-groupee'
import { champsNouveauMotDePasse, confirmationIdentique, ERREUR_CONFIRMATION } from '@/lib/validation'

import { changerMotDePasse } from './securite'

const schema = z
  .object({ ancien: z.string().max(128), ...champsNouveauMotDePasse })
  .refine(confirmationIdentique, ERREUR_CONFIRMATION)

type Saisie = z.output<typeof schema>

const VIDE: Saisie = { ancien: '', mot_de_passe: '', confirmation: '' }

export function LigneMotDePasse() {
  const [ouverte, setOuverte] = useState(false)
  const formulaire = useForm({ resolver: zodResolver(schema), defaultValues: VIDE })
  const erreurs = formulaire.formState.errors
  const envoi = useMutation({
    mutationFn: ({ ancien, mot_de_passe }: Saisie) => changerMotDePasse(ancien, mot_de_passe),
    onError: (erreur) => {
      if (!(erreur instanceof ErreurApi)) return
      if (erreur.code === 'mot_de_passe_incorrect' || erreur.code === 'ancien_mot_de_passe_requis') {
        formulaire.setError('ancien', { message: erreur.message })
      }
    },
  })

  const fermer = () => {
    setOuverte(false)
    envoi.reset()
    formulaire.reset(VIDE)
  }
  const soumettre = formulaire.handleSubmit((saisie) => envoi.mutate(saisie))
  const erreurGenerale = envoi.isError && !erreurs.ancien ? <Alerte>{messageErreur(envoi.error)}</Alerte> : null

  return (
    <>
      <LigneListe icone={Key} teinte="orange" titre="Mot de passe" valeur="••••••" onClick={() => setOuverte(true)} />
      <Feuille
        ouverte={ouverte}
        surFermeture={fermer}
        titre={envoi.isSuccess ? 'Mot de passe changé' : 'Changer le mot de passe'}
        description={
          envoi.isSuccess ? 'Vos autres appareils sont déconnectés.' : 'Vos autres appareils seront déconnectés.'
        }
        pied={
          envoi.isSuccess ? (
            <Bouton className="w-full" onClick={fermer}>
              Terminé
            </Bouton>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Bouton variante="contour" onClick={fermer} disabled={envoi.isPending}>
                Annuler
              </Bouton>
              <Bouton type="submit" form="changer-mot-de-passe" disabled={envoi.isPending}>
                {envoi.isPending ? 'Un instant…' : 'Enregistrer'}
              </Bouton>
            </div>
          )
        }
      >
        {envoi.isSuccess ? (
          <div className="flex justify-center py-4 animate-apparition">
            <CocheAnimee taille={72} libelle="Mot de passe changé" />
          </div>
        ) : (
          <form id="changer-mot-de-passe" noValidate className="space-y-4" onSubmit={(e) => void soumettre(e)}>
            <ChampMotDePasse
              libelle="Mot de passe actuel"
              autoComplete="current-password"
              aide="Compte ouvert avec Google, sans mot de passe ? Laissez vide."
              erreur={erreurs.ancien?.message}
              {...formulaire.register('ancien')}
            />
            <ChampMotDePasse
              libelle="Nouveau mot de passe"
              autoComplete="new-password"
              aide="8 caractères au moins, avec une lettre et un chiffre."
              erreur={erreurs.mot_de_passe?.message}
              {...formulaire.register('mot_de_passe')}
            />
            <ChampMotDePasse
              libelle="Confirmez le nouveau mot de passe"
              autoComplete="new-password"
              erreur={erreurs.confirmation?.message}
              {...formulaire.register('confirmation')}
            />
            {erreurGenerale}
          </form>
        )}
      </Feuille>
    </>
  )
}
