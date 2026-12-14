/**
 * Définir ou changer son code secret (PUT /moi/code-secret), comme sur Wave : le mot de
 * passe d'abord, puis le nouveau code deux fois sur le pavé.
 */
import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { ErreurApi, messageErreur } from '@/api/erreurs'
import { changerCodeSecret } from '@/api/moi'
import { CocheAnimee } from '@/composants/CocheAnimee'
import { PaveCodeSecret } from '@/composants/PaveCodeSecret'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { ChampMotDePasse } from '@/composants/ui/champ-mot-de-passe'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { variantesBouton } from '@/composants/ui/variantes-bouton'

import { useMonCompte, useRafraichirCompte } from './donnees'

type Etape = 'mot_de_passe' | 'code' | 'confirmation' | 'termine'

export function CodeSecret() {
  const moi = useMonCompte()
  const rafraichir = useRafraichirCompte()
  const [etape, setEtape] = useState<Etape>('mot_de_passe')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreurMotDePasse, setErreurMotDePasse] = useState<string>()
  const [code, setCode] = useState('')
  const [erreurCode, setErreurCode] = useState<string>()
  // Change à chaque nouvelle saisie : le pavé repart vide.
  const [saisie, setSaisie] = useState(0)

  const envoi = useMutation({
    mutationFn: (nouveau: string) => changerCodeSecret(motDePasse, nouveau),
    onSuccess: async () => {
      setEtape('termine')
      await rafraichir()
    },
    onError: (erreur) => {
      if (erreur instanceof ErreurApi && erreur.code === 'mot_de_passe_incorrect') {
        setErreurMotDePasse('Mot de passe incorrect.')
        setEtape('mot_de_passe')
      }
    },
  })

  const definir = !moi.a_code_secret
  const titre = definir ? 'Définir mon code secret' : 'Changer mon code secret'

  return (
    <div className="max-w-2xl space-y-6">
      <EnTetePage
        titre={titre}
        sousTitre="4 chiffres qui protègent vos paiements."
        retour={{ to: '/compte', libelle: 'Mon compte' }}
      />
      <Carte className="mx-auto max-w-md py-8">
        {etape === 'mot_de_passe' && (
          <form
            noValidate
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault()
              if (!motDePasse) return setErreurMotDePasse('Saisissez votre mot de passe.')
              setErreurMotDePasse(undefined)
              envoi.reset()
              setEtape('code')
            }}
          >
            <p className="text-[15px] font-medium">D’abord, votre mot de passe.</p>
            <ChampMotDePasse
              libelle="Mot de passe"
              autoComplete="current-password"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              erreur={erreurMotDePasse}
            />
            {envoi.isError && !erreurMotDePasse && <Alerte>{messageErreur(envoi.error)}</Alerte>}
            <Bouton type="submit" taille="grande" className="w-full">
              Continuer
            </Bouton>
          </form>
        )}
        {etape === 'code' && (
          <PaveCodeSecret
            key={`code-${saisie}`}
            titre="Choisissez votre code"
            sousTitre="Évitez 1234, 0000 ou votre date de naissance."
            erreur={erreurCode}
            onValider={(choisi) => {
              setCode(choisi)
              setErreurCode(undefined)
              setSaisie((n) => n + 1)
              setEtape('confirmation')
            }}
          />
        )}
        {etape === 'confirmation' && (
          <PaveCodeSecret
            key={`confirmation-${saisie}`}
            titre="Confirmez votre code"
            sousTitre="Saisissez-le une seconde fois."
            chargement={envoi.isPending}
            erreur={envoi.isError ? messageErreur(envoi.error) : undefined}
            onValider={(confirme) => {
              if (confirme !== code) {
                setErreurCode('Les deux codes ne correspondent pas. Recommencez.')
                setSaisie((n) => n + 1)
                setEtape('code')
                return
              }
              envoi.mutate(confirme)
            }}
          />
        )}
        {etape === 'termine' && (
          <div className="flex flex-col items-center gap-4 text-center animate-apparition">
            <CocheAnimee taille={80} libelle="Code enregistré" />
            <div className="space-y-1">
              <h2 className="text-[22px] font-bold tracking-tight">Code secret enregistré</h2>
              <p className="text-[15px] text-muted-foreground">Gardez-le pour vous, ne le donnez à personne.</p>
            </div>
            <Link to="/compte" className={variantesBouton({ className: 'w-full' })}>
              Retour à mon compte
            </Link>
          </div>
        )}
      </Carte>
    </div>
  )
}
