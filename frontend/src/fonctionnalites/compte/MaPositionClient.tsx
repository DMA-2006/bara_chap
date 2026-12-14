/**
 * Ma position (client) : la commune et le repère habituels, là où les pros viendront. On pose
 * l'épingle sur la carte intégrée (ou « Ma position »), la commune se remplit seule ; on peut
 * aussi la choisir dans la liste. Enregistré par PATCH /moi/entreprise. Rien ne quitte l'app.
 * Sans activité client, l'écran renvoie vers ce qui convient (activer, ou la position du pro).
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { MapPin } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { messageErreur } from '@/api/erreurs'
import { modifierMonLieu } from '@/api/moi'
import { ChoixPosition } from '@/composants/carte/ChoixPosition'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ, Choix } from '@/composants/ui/champ'
import { EtatVide } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'
import { champCommune, champTexte, COMMUNES } from '@/lib/validation'

import { useMonCompte, useRafraichirCompte } from './donnees'

const schema = z.object({ commune: champCommune, adresse: champTexte(300, 'Le quartier ou repère') })

const RETOUR = { to: '/compte', libelle: 'Mon compte' } as const

export function MaPositionClient() {
  const moi = useMonCompte()
  if (moi.entreprise) return <FormulaireLieu commune={moi.entreprise.commune} adresse={moi.entreprise.adresse} />
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <GrandTitre titre="Ma position" retour={RETOUR} />
      {moi.est_prestataire ? (
        <EtatVide
          icone={MapPin}
          titre="Votre position de pro"
          texte="Elle se règle dans votre espace prestataire."
          action={
            <Link to="/reparateur/position" className={variantesBouton()}>
              Ma position de pro
            </Link>
          }
        />
      ) : (
        <EtatVide
          icone={MapPin}
          titre="Aucun lieu pour l’instant"
          texte="Activez « Trouver des prestataires » pour donner votre commune."
          action={
            <Link to="/compte/devenir-client" className={variantesBouton()}>
              Activer
            </Link>
          }
        />
      )}
    </div>
  )
}

function FormulaireLieu({ commune, adresse }: z.input<typeof schema>) {
  const rafraichir = useRafraichirCompte()
  const naviguer = useNavigate()
  const formulaire = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { commune, adresse },
  })
  const envoi = useMutation({
    mutationFn: modifierMonLieu,
    onSuccess: async () => {
      await rafraichir()
      await naviguer({ to: '/compte' })
    },
  })
  const soumettre = formulaire.handleSubmit((saisie) => envoi.mutate(saisie))
  const erreurs = formulaire.formState.errors

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <GrandTitre titre="Ma position" sousTitre="Là où les pros viendront vous aider." retour={RETOUR} />
      <form onSubmit={(e) => void soumettre(e)} noValidate className="space-y-5">
        <div className="overflow-hidden rounded-2xl bg-card p-3 shadow-carte">
          <ChoixPosition
            valeur={CENTRES_COMMUNES[commune]}
            hauteur={240}
            surChoix={(choix) => {
              if (choix.commune && choix.commune !== formulaire.getValues('commune')) {
                formulaire.setValue('commune', choix.commune, { shouldValidate: true, shouldDirty: true })
              }
            }}
          />
        </div>
        <div className="space-y-4 rounded-2xl bg-card p-5 shadow-carte">
          <Choix
            libelle="Ville ou commune"
            options={COMMUNES}
            erreur={erreurs.commune?.message}
            {...formulaire.register('commune')}
          />
          <Champ
            libelle="Quartier ou repère"
            placeholder="Riviera 2, près de la pharmacie"
            aide="Un repère connu suffit. Jamais publié."
            erreur={erreurs.adresse?.message}
            {...formulaire.register('adresse')}
          />
          {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
          <Bouton type="submit" taille="grande" className="w-full" disabled={envoi.isPending}>
            {envoi.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </Bouton>
        </div>
      </form>
    </div>
  )
}
