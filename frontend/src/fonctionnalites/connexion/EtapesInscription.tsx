/** Les premières étapes de l'inscription : qui vous êtes, ce que vous voulez, où, quels services. */
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Buildings,
  Check,
  Compass,
  HandHeart,
  type Icon,
  IdentificationCard,
  MagnifyingGlass,
  MapPin,
  User,
  Wallet,
  Wrench,
} from '@phosphor-icons/react'
import { useId, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import type { z } from 'zod'

import { type Metier, METIERS } from '@/api/demandes'
import type { TypeCompte } from '@/api/inscription'
import type { Commune } from '@/api/types'
import type { Teinte } from '@/composants/teintes'
import { ChoixOperateur } from '@/composants/Operateurs'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { Cases } from '@/composants/ui/cases'
import { Champ, Choix } from '@/composants/ui/champ'
import { classesLibelle } from '@/composants/ui/saisie'
import { cn } from '@/lib/utils'
import { COMMUNES, COMMUNES_ABIDJAN } from '@/lib/validation'

import { BoutonMaPosition } from './BoutonMaPosition'
import { CadreEtape, CarteChoix } from './CadreEtape'
import { ChoixMotDePasse } from './ChoixMotDePasse'
import {
  type PropsEtape,
  schemaIdentite,
  schemaLieu,
  schemaObjectifs,
  schemaPaiement,
  schemaProfil,
  schemaServices,
} from './parcours-inscription'

const TYPES: readonly { valeur: TypeCompte; titre: string; detail: string; icone: Icon; teinte: Teinte }[] = [
  { valeur: 'particulier', titre: 'Particulier', detail: 'Pour vous et votre famille', icone: User, teinte: 'bleu' },
  {
    valeur: 'entreprise',
    titre: 'Entreprise',
    detail: 'Boutique, bureau, maquis…',
    icone: Buildings,
    teinte: 'indigo',
  },
]

export function EtapeProfil({ saisie, onSuivant }: PropsEtape) {
  const [choix, setChoix] = useState(saisie.type_compte)
  const [erreur, setErreur] = useState<string | null>(null)
  return (
    <CadreEtape
      titre="Vous êtes…"
      intro="Choisissez ce qui vous ressemble."
      icone={User}
      teinte="bleu"
      focaliser={false}
      pourquoi="Aucune pièce d’identité n’est demandée."
      erreur={erreur}
      onSubmit={() => {
        const resultat = schemaProfil.safeParse({ type_compte: choix ?? undefined })
        if (resultat.success) onSuivant(resultat.data)
        else setErreur(resultat.error.issues[0]?.message ?? null)
      }}
    >
      <div role="radiogroup" aria-label="Vous êtes" className="grid grid-cols-2 gap-3">
        {TYPES.map(({ valeur, titre, detail, icone, teinte }) => (
          <CarteChoix
            key={valeur}
            type="radio"
            disposition="colonne"
            choisi={choix === valeur}
            onClick={() => {
              setChoix(valeur)
              setErreur(null)
            }}
            icone={icone}
            teinte={teinte}
            titre={titre}
            detail={detail}
          />
        ))}
      </div>
    </CadreEtape>
  )
}

export function EtapeObjectifs({ saisie, onSuivant, onRetour }: PropsEtape) {
  const [choix, setChoix] = useState({ client: saisie.client, prestataire: saisie.prestataire })
  const [erreur, setErreur] = useState<string | null>(null)
  const basculer = (cle: keyof typeof choix) => {
    setChoix((avant) => ({ ...avant, [cle]: !avant[cle] }))
    setErreur(null)
  }
  return (
    <CadreEtape
      titre="Vous voulez…"
      intro="L’un, l’autre, ou les deux."
      icone={Compass}
      teinte="violet"
      erreur={erreur}
      onRetour={() => onRetour?.(choix)}
      onSubmit={() => {
        const resultat = schemaObjectifs.safeParse(choix)
        if (resultat.success) onSuivant(resultat.data)
        else setErreur(resultat.error.issues[0]?.message ?? null)
      }}
    >
      <div role="group" aria-label="Vous voulez" className="space-y-3">
        <CarteChoix
          type="checkbox"
          choisi={choix.client}
          onClick={() => basculer('client')}
          icone={MagnifyingGlass}
          teinte="menthe"
          titre="Trouver des prestataires"
          detail="Un besoin ? Recevez des devis."
        />
        <CarteChoix
          type="checkbox"
          choisi={choix.prestataire}
          onClick={() => basculer('prestataire')}
          icone={Wrench}
          teinte="orange"
          titre="Proposer mes services"
          detail="Des clients près de chez vous."
        />
      </div>
      <p className="text-center text-[13px] text-muted-foreground">
        Vous pourrez activer l’autre plus tard, depuis votre compte.
      </p>
    </CadreEtape>
  )
}

export function EtapeIdentite({ saisie, onSuivant, onRetour }: PropsEtape) {
  const formulaire = useForm<z.input<typeof schemaIdentite>, unknown, z.output<typeof schemaIdentite>>({
    resolver: zodResolver(schemaIdentite),
    defaultValues: {
      nom: saisie.nom,
      telephone: saisie.telephone,
      email: saisie.email,
      mot_de_passe: saisie.mot_de_passe,
      confirmation: saisie.confirmation,
    },
  })
  const erreurs = formulaire.formState.errors
  return (
    <CadreEtape
      titre="Faisons connaissance"
      intro="Pour créer votre compte."
      icone={IdentificationCard}
      teinte="indigo"
      pourquoi="L’e-mail pour vous connecter, le téléphone pour vous joindre."
      onRetour={() => onRetour?.(formulaire.getValues())}
      onSubmit={(e) => void formulaire.handleSubmit(onSuivant)(e)}
    >
      <div className="space-y-4">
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
          placeholder="07 00 00 00 00"
          erreur={erreurs.telephone?.message}
          {...formulaire.register('telephone')}
        />
        <Champ
          libelle="Adresse e-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="vous@exemple.ci"
          aide="Vous y recevrez un code."
          erreur={erreurs.email?.message}
          {...formulaire.register('email')}
        />
        <ChoixMotDePasse register={formulaire.register} erreurs={erreurs} />
      </div>
    </CadreEtape>
  )
}

export function EtapeLieu({ saisie, onSuivant, onRetour }: PropsEtape) {
  const schema = schemaLieu(saisie)
  const formulaire = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    // Vide tant que rien n'est choisi : le select affiche « Choisir… ».
    defaultValues: {
      commune: saisie.commune as Commune,
      adresse: saisie.adresse,
      nom_entreprise: saisie.nom_entreprise,
    },
  })
  const erreurs = formulaire.formState.errors
  const entrepriseCliente = saisie.client && saisie.type_compte === 'entreprise'
  return (
    <CadreEtape
      titre={saisie.client ? 'Où êtes-vous ?' : 'Où êtes-vous basé ?'}
      intro={saisie.client ? 'Les pros viendront ici.' : 'Votre commune principale.'}
      icone={MapPin}
      teinte="rouge"
      pourquoi={saisie.client ? 'Votre adresse n’est jamais publiée.' : 'Pour recevoir les besoins près de chez vous.'}
      onRetour={() => onRetour?.(formulaire.getValues())}
      onSubmit={(e) => void formulaire.handleSubmit(onSuivant)(e)}
    >
      <div className="space-y-4">
        {entrepriseCliente && (
          <Champ
            libelle="Nom de l’entreprise"
            autoComplete="organization"
            erreur={erreurs.nom_entreprise?.message}
            {...formulaire.register('nom_entreprise')}
          />
        )}
        <BoutonMaPosition surCommune={(commune) => formulaire.setValue('commune', commune, { shouldValidate: true })} />
        <Choix
          libelle="Ville ou commune"
          options={COMMUNES}
          erreur={erreurs.commune?.message}
          {...formulaire.register('commune')}
        />
        {saisie.client && (
          <Champ
            libelle="Quartier ou repère"
            autoComplete="street-address"
            placeholder="Riviera 2, près de la pharmacie"
            aide="Un repère connu suffit."
            erreur={erreurs.adresse?.message}
            {...formulaire.register('adresse')}
          />
        )}
      </div>
    </CadreEtape>
  )
}

export function EtapeServices({ saisie, onSuivant, onRetour }: PropsEtape) {
  const formulaire = useForm({
    resolver: zodResolver(schemaServices),
    defaultValues: {
      metiers: saisie.metiers,
      communes: saisie.communes.length || !saisie.commune ? saisie.communes : [saisie.commune],
    },
  })
  const erreurs = formulaire.formState.errors
  return (
    <CadreEtape
      titre="Quels services proposez-vous ?"
      intro="Touchez tout ce que vous savez faire."
      icone={Wrench}
      teinte="orange"
      onRetour={() => onRetour?.(formulaire.getValues())}
      onSubmit={(e) => void formulaire.handleSubmit(onSuivant)(e)}
    >
      <Controller
        control={formulaire.control}
        name="metiers"
        render={({ field }) => (
          <GrilleServices valeurs={field.value} surChangement={field.onChange} erreur={erreurs.metiers?.message} />
        )}
      />
      <Controller
        control={formulaire.control}
        name="communes"
        render={({ field }) => (
          <ChoixCommunes valeurs={field.value} surChangement={field.onChange} erreur={erreurs.communes?.message} />
        )}
      />
    </CadreEtape>
  )
}

export function GrilleServices({
  valeurs,
  surChangement,
  erreur,
}: {
  valeurs: readonly Metier[]
  surChangement: (valeurs: Metier[]) => void
  erreur?: string | undefined
}) {
  const id = useId()
  const basculer = (metier: Metier) =>
    surChangement(valeurs.includes(metier) ? valeurs.filter((m) => m !== metier) : [...valeurs, metier])
  return (
    <fieldset className="space-y-3" aria-describedby={erreur ? `${id}-erreur` : undefined}>
      <legend className={cn(classesLibelle, 'flex w-full items-baseline justify-between')}>
        Vos services
        {valeurs.length > 0 && (
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {valeurs.length} choisi{valeurs.length > 1 ? 's' : ''}
          </span>
        )}
      </legend>
      <div className="grid grid-cols-3 gap-2.5 pt-1">
        {(Object.entries(METIERS) as [Metier, string][]).map(([metier, libelle]) => {
          const choisi = valeurs.includes(metier)
          return (
            <button
              key={metier}
              type="button"
              role="checkbox"
              aria-checked={choisi}
              onClick={() => basculer(metier)}
              className={cn(
                'relative flex min-h-26 flex-col items-center justify-center gap-2.5 rounded-xl bg-card px-1.5 py-3 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]',
                choisi
                  ? 'bg-primary-doux/60 ring-2 ring-primary'
                  : 'ring-1 ring-border hover:bg-muted/40 hover:ring-foreground/20',
              )}
            >
              <TuileMetier metier={metier} choisie={choisi} className="size-10 rounded-xl" />
              <span className="text-xs leading-tight font-medium">{libelle}</span>
              {choisi && (
                <span
                  aria-hidden
                  className="absolute top-2 right-2 flex size-5 animate-ressort items-center justify-center rounded-full bg-primary text-white"
                >
                  <Check className="size-3" weight="bold" />
                </span>
              )}
            </button>
          )
        })}
      </div>
      {erreur && (
        <p id={`${id}-erreur`} className="text-[13px] font-medium text-destructive">
          {erreur}
        </p>
      )}
    </fieldset>
  )
}

const VILLES_INTERIEUR = (Object.keys(COMMUNES) as Commune[]).filter(
  (commune) => !(COMMUNES_ABIDJAN as readonly Commune[]).includes(commune),
)

/** Les communes d'Abidjan en pastilles, les autres villes ajoutées depuis une liste. */
export function ChoixCommunes({
  valeurs,
  surChangement,
  erreur,
}: {
  valeurs: readonly Commune[]
  surChangement: (valeurs: Commune[]) => void
  erreur?: string | undefined
}) {
  const villesChoisies = VILLES_INTERIEUR.filter((ville) => valeurs.includes(ville))
  const options = Object.fromEntries(
    [...COMMUNES_ABIDJAN, ...villesChoisies].map((commune) => [commune, COMMUNES[commune].replace('Abidjan · ', '')]),
  ) as Record<Commune, string>
  const autres = Object.fromEntries(
    VILLES_INTERIEUR.filter((ville) => !valeurs.includes(ville)).map((ville) => [ville, COMMUNES[ville]]),
  )
  return (
    <div className="space-y-3">
      <Cases
        libelle="Où intervenez-vous ?"
        aide="Abidjan, et les villes que vous ajoutez."
        options={options}
        valeurs={valeurs}
        surChangement={surChangement}
        erreur={erreur}
      />
      <Choix
        libelle="Ajouter une ville de l’intérieur"
        options={autres}
        value=""
        onChange={(e) => {
          const ville = e.target.value as Commune
          if (ville) surChangement([...valeurs, ville])
        }}
      />
    </div>
  )
}

export function EtapePaiement({ saisie, onSuivant, onRetour }: PropsEtape) {
  const schema = schemaPaiement(saisie)
  const formulaire = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      numero_paiement: saisie.numero_paiement,
      moyen_paiement: saisie.moyen_paiement,
      reference_nom: saisie.reference_nom,
      reference_telephone: saisie.reference_telephone,
    },
  })
  const erreurs = formulaire.formState.errors
  return (
    <CadreEtape
      titre="Paiement et confiance"
      intro="Vos gains, et qui vous recommande."
      icone={Wallet}
      teinte="vert"
      pourquoi="Pour changer ce numéro plus tard, votre code secret sera demandé."
      onRetour={() => onRetour?.(formulaire.getValues())}
      onSubmit={(e) => void formulaire.handleSubmit(onSuivant)(e)}
    >
      <Controller
        control={formulaire.control}
        name="moyen_paiement"
        render={({ field }) => <ChoixOperateur valeur={field.value} surChoix={field.onChange} />}
      />
      <Champ
        libelle="Numéro Mobile Money"
        type="tel"
        inputMode="tel"
        placeholder={saisie.telephone || '07 00 00 00 00'}
        aide="Vide : payé sur votre téléphone."
        erreur={erreurs.numero_paiement?.message}
        {...formulaire.register('numero_paiement')}
      />
      <fieldset className="space-y-4 rounded-2xl bg-muted/50 p-4">
        <legend className="sr-only">Une personne qui vous recommande (facultatif)</legend>
        <div className="flex items-center gap-3">
          <TuileIcone icone={HandHeart} teinte="rose" />
          <div className="space-y-0.5">
            <p className="font-bold">
              Qui vous recommande ? <span className="text-sm font-normal text-muted-foreground">(facultatif)</span>
            </p>
            <p className="text-[13px] leading-snug text-muted-foreground">Un ancien client ou patron.</p>
          </div>
        </div>
        <Champ libelle="Son nom" erreur={erreurs.reference_nom?.message} {...formulaire.register('reference_nom')} />
        <Champ
          libelle="Son téléphone"
          type="tel"
          inputMode="tel"
          erreur={erreurs.reference_telephone?.message}
          {...formulaire.register('reference_telephone')}
        />
      </fieldset>
    </CadreEtape>
  )
}
