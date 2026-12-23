/**
 * Un prestataire active « Trouver des prestataires » (POST /moi/client) : pour lui-même
 * (particulier : sa commune et un repère suffisent) ou pour son entreprise (avec son nom).
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { Buildings, User } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { messageErreur } from '@/api/erreurs'
import { devenirClient } from '@/api/moi'
import type { TypeCompte } from '@/api/inscription'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Champ, Choix } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { classesLibelle } from '@/composants/ui/saisie'
import { cn } from '@/lib/utils'
import { champCommune, champTexte, COMMUNES } from '@/lib/validation'

import { useMonCompte, useRafraichirCompte } from './donnees'

const schema = z
  .object({
    type_client: z.enum(['particulier', 'entreprise']),
    commune: champCommune,
    adresse: champTexte(300, 'Le quartier ou repère'),
    nom_entreprise: z.string().trim().max(160, { error: 'Le nom : 160 caractères au plus' }),
  })
  .refine((saisie) => saisie.type_client === 'particulier' || saisie.nom_entreprise.length > 0, {
    path: ['nom_entreprise'],
    error: 'Le nom de l’entreprise est obligatoire',
  })
  .transform(({ nom_entreprise, ...reste }) => ({
    ...reste,
    nom_entreprise: reste.type_client === 'entreprise' ? nom_entreprise : null,
  }))

const TYPES: readonly { valeur: TypeCompte; libelle: string; texte: string; icone: typeof User }[] = [
  { valeur: 'particulier', libelle: 'Pour moi', texte: 'Particulier', icone: User },
  { valeur: 'entreprise', libelle: 'Pour mon entreprise', texte: 'Entreprise', icone: Buildings },
]

export function DevenirClient() {
  const moi = useMonCompte()
  const rafraichir = useRafraichirCompte()
  const naviguer = useNavigate()
  const formulaire = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      type_client: moi.type_compte ?? 'particulier',
      commune: moi.reparateur?.communes[0] ?? ('' as z.input<typeof schema>['commune']),
      adresse: '',
      nom_entreprise: '',
    },
  })
  const type = useWatch({ control: formulaire.control, name: 'type_client' })
  const envoi = useMutation({
    mutationFn: devenirClient,
    onSuccess: async () => {
      await rafraichir()
      await naviguer({ to: '/client' })
    },
  })
  const soumettre = formulaire.handleSubmit((saisie) => envoi.mutate(saisie))
  const erreurs = formulaire.formState.errors

  return (
    <div className="max-w-2xl space-y-6">
      <EnTetePage
        titre="Trouver des prestataires"
        sousTitre="Vous aussi, exposez vos besoins."
        retour={{ to: '/compte', libelle: 'Mon compte' }}
      />
      <Carte>
        <form onSubmit={(e) => void soumettre(e)} noValidate className="space-y-5">
          <fieldset className="space-y-2">
            <legend className={classesLibelle}>Pour qui ?</legend>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {TYPES.map(({ valeur, libelle, texte, icone: Icone }) => {
                const choisi = type === valeur
                return (
                  <label
                    key={valeur}
                    className={cn(
                      'flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 px-3 py-4 text-center transition-all active:scale-[0.98] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                      choisi ? 'border-primary bg-primary-doux/60' : 'border-border bg-card hover:bg-muted/60',
                    )}
                  >
                    <input type="radio" value={valeur} className="sr-only" {...formulaire.register('type_client')} />
                    <span
                      className={cn(
                        'flex size-11 items-center justify-center rounded-full',
                        choisi ? 'bg-primary text-white' : 'bg-muted text-foreground',
                      )}
                    >
                      <Icone className="size-5" weight={choisi ? 'fill' : 'regular'} aria-hidden />
                    </span>
                    <span className="text-sm font-semibold">{libelle}</span>
                    <span className="text-xs text-muted-foreground">{texte}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          {type === 'entreprise' && (
            <Champ
              libelle="Nom de l’entreprise"
              autoComplete="organization"
              erreur={erreurs.nom_entreprise?.message}
              {...formulaire.register('nom_entreprise')}
            />
          )}
          <Choix
            libelle="Ville ou commune"
            options={COMMUNES}
            erreur={erreurs.commune?.message}
            {...formulaire.register('commune')}
          />
          <Champ
            libelle="Quartier ou repère"
            placeholder="Ex. Riviera 2, près de la pharmacie"
            aide="Pour que le pro vous trouve. Jamais publié."
            erreur={erreurs.adresse?.message}
            {...formulaire.register('adresse')}
          />
          {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
          <Bouton type="submit" taille="grande" className="w-full" disabled={envoi.isPending}>
            {envoi.isPending ? 'Activation…' : 'Activer'}
          </Bouton>
        </form>
      </Carte>
    </div>
  )
}
