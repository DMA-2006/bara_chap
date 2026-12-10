/**
 * Nouvelle demande : la panne, son urgence, des photos, une note vocale et le lieu.
 * Tout part par la file d'envoi : le formulaire fonctionne aussi sans réseau.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { type ComponentProps, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { envoyerDemande, FICHIERS_MAX, type Metier, METIERS, type Urgence, URGENCES } from '@/api/demandes'
import type { MonCompte } from '@/api/types'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Choix } from '@/composants/ui/champ'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { cn } from '@/lib/utils'
import { champCommune, COMMUNES } from '@/lib/validation'

import { ChampsLieu } from './ChampsLieu'
import { lieuVide, partieLieu, type SaisieLieu, schemaLieu, versLieu } from './lieu'
import { ChoixFichiers } from './ChoixFichiers'

const cles = <T extends string>(objet: Readonly<Record<T, unknown>>) => Object.keys(objet) as [T, ...T[]]

const schemaDemande = z
  .object({
    categorie: z.enum(cles<Metier>(METIERS), { error: 'Choisissez le type de travaux' }),
    urgence: z.enum(cles<Urgence>(URGENCES)),
    description: z
      .string()
      .trim()
      .min(10, { error: 'Décrivez la panne en quelques mots (10 caractères au moins)' })
      .max(2000, { error: '2 000 caractères au plus' }),
    commune: champCommune,
    avecLieu: z.boolean(),
    lieu: z.custom<SaisieLieu>(),
  })
  .superRefine((saisie, contexte) => {
    if (!saisie.avecLieu) return
    const resultat = schemaLieu.safeParse(saisie.lieu)
    if (resultat.success) return
    for (const probleme of resultat.error.issues) {
      contexte.addIssue({ code: 'custom', message: probleme.message, path: ['lieu', ...probleme.path] })
    }
  })

type SaisieDemande = z.input<typeof schemaDemande>

function TuileChoix({
  libelle,
  aide,
  selectionne,
  ...props
}: { libelle: string; aide?: string; selectionne: boolean } & ComponentProps<'input'>) {
  return (
    <label
      className={cn(
        'flex cursor-pointer flex-col gap-0.5 rounded-md border p-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
        selectionne ? 'border-primary bg-primary/5' : 'hover:bg-muted',
      )}
    >
      <input type="radio" className="sr-only" {...props} />
      <span className="font-medium">{libelle}</span>
      {aide && <span className="text-xs text-muted-foreground">{aide}</span>}
    </label>
  )
}

export function FormulaireDemande({
  moi,
  surEnvoyee,
  categorieInitiale,
}: {
  moi: MonCompte
  surEnvoyee: () => void
  /** Le métier choisi sur la page d'accueil, s'il y en a un. */
  categorieInitiale?: Metier | undefined
}) {
  const [photos, setPhotos] = useState<File[]>([])
  const [vocal, setVocal] = useState<Blob>()
  const [erreur, setErreur] = useState<string>()

  const formulaire = useForm<SaisieDemande, unknown, z.output<typeof schemaDemande>>({
    resolver: zodResolver(schemaDemande),
    defaultValues: {
      categorie: categorieInitiale,
      urgence: 'normale',
      description: '',
      commune: moi.entreprise?.commune ?? ('' as SaisieDemande['commune']),
      avecLieu: true,
      lieu: lieuVide({ nom: moi.utilisateur.nom, telephone: moi.utilisateur.telephone }),
    },
  })
  const { errors, isSubmitting } = formulaire.formState
  const [categorie, urgence, avecLieu] = useWatch({
    control: formulaire.control,
    name: ['categorie', 'urgence', 'avecLieu'],
  })

  const soumettre = formulaire.handleSubmit(async (saisie) => {
    setErreur(undefined)
    try {
      await envoyerDemande({
        categorie: saisie.categorie,
        urgence: saisie.urgence,
        description: saisie.description,
        commune: saisie.commune,
        photos,
        vocal,
        lieu: saisie.avecLieu ? versLieu(schemaLieu.parse(saisie.lieu)) : undefined,
      })
      surEnvoyee()
    } catch {
      // Seule l'écriture dans le téléphone peut échouer ici (stockage plein, navigation privée).
      setErreur('La demande n’a pas pu être enregistrée sur ce téléphone. Libérez de la place et réessayez.')
    }
  })

  return (
    <form onSubmit={(e) => void soumettre(e)} noValidate className="space-y-8">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Type de travaux</legend>
        <div className="grid grid-cols-3 gap-2">
          {cles<Metier>(METIERS).map((metier) => (
            <TuileChoix
              key={metier}
              libelle={METIERS[metier]}
              value={metier}
              selectionne={categorie === metier}
              {...formulaire.register('categorie')}
            />
          ))}
        </div>
        {errors.categorie && <p className="text-sm text-destructive">{errors.categorie.message}</p>}
      </fieldset>

      <ZoneTexte
        libelle="Que se passe-t-il ?"
        aide="Ce qui ne marche pas, depuis quand, la marque de l’appareil si vous la connaissez."
        rows={5}
        maxLength={2000}
        erreur={errors.description?.message}
        {...formulaire.register('description')}
      />

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Urgence</legend>
        <div className="grid grid-cols-3 gap-2">
          {cles<Urgence>(URGENCES).map((niveau) => (
            <TuileChoix
              key={niveau}
              libelle={URGENCES[niveau].libelle}
              aide={URGENCES[niveau].aide}
              value={niveau}
              selectionne={urgence === niveau}
              {...formulaire.register('urgence')}
            />
          ))}
        </div>
      </fieldset>

      <ChoixFichiers photos={photos} surPhotos={setPhotos} vocal={vocal} surVocal={setVocal} places={FICHIERS_MAX} />

      <Choix
        libelle="Commune"
        options={COMMUNES}
        erreur={errors.commune?.message}
        {...formulaire.register('commune')}
      />

      <div className="space-y-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" {...formulaire.register('avecLieu')} />
          Indiquer le lieu exact maintenant (vous pourrez le faire plus tard)
        </label>
        {avecLieu && <ChampsLieu formulaire={partieLieu(formulaire)} />}
      </div>

      {erreur && <Alerte>{erreur}</Alerte>}
      <Bouton type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Enregistrement…' : 'Envoyer la demande'}
      </Bouton>
      <p className="text-center text-xs text-muted-foreground">
        Sans réseau, la demande est gardée sur ce téléphone et part dès que la connexion revient.
      </p>
    </form>
  )
}
