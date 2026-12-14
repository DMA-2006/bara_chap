/**
 * Exposer un besoin, en étapes courtes façon iOS (1/5…) : le service en grosses tuiles
 * colorées, la description (texte, photos, note vocale), le lieu (épingle sur la carte
 * intégrée, commune détectée, quartier et repère), l'urgence, puis un récapitulatif.
 * Tout part par la file d'envoi : le formulaire fonctionne aussi sans réseau.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { CaretLeft, Clock, Lightning, MapPin, Note, PaperPlaneTilt, Siren, WifiSlash } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { type ComponentProps, useEffect, useRef, useState } from 'react'
import { type FieldErrors, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { envoyerDemande, FICHIERS_MAX, type Metier, METIERS, type Urgence, URGENCES } from '@/api/demandes'
import type { MonCompte } from '@/api/types'
import { CocheAnimee } from '@/composants/CocheAnimee'
import { styleMetier } from '@/composants/icones-metiers'
import { fondTeinte, TEINTES, type Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Choix } from '@/composants/ui/champ'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { plusCodeAffiche } from '@/lib/geo/pluscode'
import { cn } from '@/lib/utils'
import { champCommune, COMMUNES } from '@/lib/validation'

import { ChampsLieu } from './ChampsLieu'
import { ChoixFichiers } from './ChoixFichiers'
import { type ChampDemande, DERNIERE_ETAPE, ETAPES_FORMULAIRE, etapeDeLErreur } from './etapes-formulaire'
import { composerAdresse, lieuVide, partieLieu, type SaisieLieu, schemaLieu, versLieu } from './lieu'

const cles = <T extends string>(objet: Readonly<Record<T, unknown>>) => Object.keys(objet) as [T, ...T[]]

const schemaDemande = z
  .object({
    categorie: z.enum(cles<Metier>(METIERS), { error: 'Choisissez un service' }),
    urgence: z.enum(cles<Urgence>(URGENCES)),
    description: z
      .string()
      .trim()
      .min(10, { error: 'Quelques mots de plus, s’il vous plaît (10 caractères au moins)' })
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

const ICONES_URGENCE: Readonly<Record<Urgence, { icone: Icon; teinte: Teinte }>> = {
  normale: { icone: Clock, teinte: 'vert' },
  urgente: { icone: Lightning, teinte: 'orange' },
  critique: { icone: Siren, teinte: 'rouge' },
}

/** Les noms des champs en erreur, à plat (« lieu.quartier »). */
function champsEnErreur(erreurs: FieldErrors, prefixe = ''): string[] {
  return Object.entries(erreurs).flatMap(([cle, valeur]) => {
    const nom = prefixe ? `${prefixe}.${cle}` : cle
    if (valeur && typeof valeur === 'object' && !('message' in valeur && typeof valeur.message === 'string')) {
      return champsEnErreur(valeur as FieldErrors, nom)
    }
    return [nom]
  })
}

/** « 2/5 » et une barre en segments : on sait où l'on est et ce qui reste. */
function Progression({ etape }: { etape: number }) {
  const { titre, teinte } = ETAPES_FORMULAIRE[etape]!
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5" aria-hidden>
        {ETAPES_FORMULAIRE.map((e, i) => (
          <span key={e.cle} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className={cn('block h-full rounded-full transition-[width] duration-300', i <= etape ? 'w-full' : 'w-0')}
              style={fondTeinte(e.teinte)}
            />
          </span>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span
          className="inline-flex h-7 items-center rounded-full px-2.5 text-[13px] font-bold tabular-nums"
          style={{ color: TEINTES[teinte].texte, backgroundColor: `${TEINTES[teinte].teinte}1f` }}
        >
          <span className="sr-only">Étape </span>
          {etape + 1}/{ETAPES_FORMULAIRE.length}
        </span>
        <h2 className="text-[26px] leading-tight font-bold tracking-tight sm:text-[28px]">{titre}</h2>
      </div>
    </div>
  )
}

/** Un service en grosse tuile colorée ; la choisir passe à l'étape suivante. */
function TuileService({
  metier,
  selectionne,
  ...props
}: { metier: Metier; selectionne: boolean } & ComponentProps<'input'>) {
  return (
    <label
      className={cn(
        'relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl px-1.5 pt-4 pb-3 text-center shadow-carte ring-2 transition-all duration-150 active:scale-[0.96] has-[:focus-visible]:ring-ring',
        selectionne ? cn(styleMetier(metier).doux, 'ring-primary') : 'bg-card ring-transparent hover:-translate-y-0.5',
      )}
    >
      <input type="radio" className="sr-only" value={metier} {...props} />
      <TuileMetier metier={metier} taille="lg" choisie={selectionne} className="size-14 rounded-[17px]" />
      <span className="text-[13px] leading-tight font-bold">{METIERS[metier]}</span>
    </label>
  )
}

/** Un niveau d'urgence en grande carte : icône colorée, libellé, aide courte. */
function TuileUrgence({
  niveau,
  selectionne,
  ...props
}: { niveau: Urgence; selectionne: boolean } & ComponentProps<'input'>) {
  const { icone, teinte } = ICONES_URGENCE[niveau]
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-4 rounded-2xl p-4 shadow-carte ring-2 transition-all duration-150 active:scale-[0.98] has-[:focus-visible]:ring-ring',
        selectionne ? cn(TEINTES[teinte].doux, 'ring-current') : 'bg-card ring-transparent',
      )}
      style={selectionne ? { color: TEINTES[teinte].teinte } : undefined}
    >
      <input type="radio" className="sr-only" value={niveau} {...props} />
      <TuileIcone icone={icone} teinte={teinte} taille="md" />
      <span className="min-w-0 flex-1 text-foreground">
        <span className="block text-[17px] font-bold">{URGENCES[niveau].libelle}</span>
        <span className="block text-sm text-muted-foreground">{URGENCES[niveau].aide}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full border-2',
          selectionne ? 'border-current' : 'border-border',
        )}
      >
        {selectionne && <span className="size-3 rounded-full bg-current" />}
      </span>
    </label>
  )
}

/** Après l'envoi : une coche qui se dessine, puis retour à l'accueil. */
function Confirmation({ horsLigne, surFin }: { horsLigne: boolean; surFin: () => void }) {
  const fin = useRef(surFin)
  useEffect(() => {
    fin.current = surFin
  })
  useEffect(() => {
    const minuterie = setTimeout(() => fin.current(), 2200)
    return () => clearTimeout(minuterie)
  }, [])
  return (
    <div role="status" className="flex animate-apparition flex-col items-center gap-4 py-12 text-center">
      <CocheAnimee taille={96} libelle="Demande enregistrée" />
      <p className="text-[26px] font-bold tracking-tight">C’est noté !</p>
      <p className="max-w-xs text-[15px] text-muted-foreground">
        {horsLigne ? 'Elle partira dès que le réseau revient.' : 'Elle part tout de suite.'}
      </p>
      <Bouton variante="contour" onClick={surFin}>
        Retour à l’accueil
      </Bouton>
    </div>
  )
}

export function FormulaireDemande({
  moi,
  surEnvoyee,
  categorieInitiale,
  descriptionInitiale,
}: {
  moi: MonCompte
  surEnvoyee: () => void
  /** Le service choisi ailleurs (accueil, profil d'un pro) : on commence alors à l'étape 2. */
  categorieInitiale?: Metier | undefined
  /** Ce que le client a commencé à écrire ailleurs. */
  descriptionInitiale?: string | undefined
}) {
  const [etape, setEtape] = useState(categorieInitiale ? 1 : 0)
  const [photos, setPhotos] = useState<File[]>([])
  const [vocal, setVocal] = useState<Blob>()
  const [erreur, setErreur] = useState<string>()
  const [envoyee, setEnvoyee] = useState<{ horsLigne: boolean }>()
  const haut = useRef<HTMLDivElement>(null)

  const formulaire = useForm<SaisieDemande, unknown, z.output<typeof schemaDemande>>({
    resolver: zodResolver(schemaDemande),
    defaultValues: {
      categorie: categorieInitiale,
      urgence: 'normale',
      description: descriptionInitiale ?? '',
      commune: moi.entreprise?.commune ?? ('' as SaisieDemande['commune']),
      avecLieu: true,
      lieu: lieuVide({ nom: moi.utilisateur.nom, telephone: moi.utilisateur.telephone }),
    },
  })
  const { errors, isSubmitting } = formulaire.formState
  const saisie = useWatch({ control: formulaire.control })
  const { cle } = ETAPES_FORMULAIRE[etape]!

  const allerA = setEtape
  const premierAffichage = useRef(true)
  useEffect(() => {
    // À chaque nouvelle étape, on remonte à sa question (pas au premier affichage).
    if (premierAffichage.current) {
      premierAffichage.current = false
      return
    }
    haut.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [etape])

  const suivant = async () => {
    const champs: ChampDemande[] = ETAPES_FORMULAIRE[etape]!.champs
    if (champs.length === 0 || (await formulaire.trigger(champs))) allerA(etape + 1)
  }

  const soumettre = formulaire.handleSubmit(
    async (valide) => {
      setErreur(undefined)
      try {
        await envoyerDemande({
          categorie: valide.categorie,
          urgence: valide.urgence,
          description: valide.description,
          commune: valide.commune,
          photos,
          vocal,
          lieu: valide.avecLieu ? versLieu(schemaLieu.parse(valide.lieu)) : undefined,
        })
        setEnvoyee({ horsLigne: !navigator.onLine })
      } catch {
        // Seule l'écriture dans le téléphone peut échouer ici (stockage plein, navigation privée).
        setErreur('La demande n’a pas pu être gardée sur ce téléphone. Libérez de la place et réessayez.')
      }
    },
    (erreurs) => {
      const rang = etapeDeLErreur(champsEnErreur(erreurs as FieldErrors))
      if (rang !== null) allerA(rang)
    },
  )

  if (envoyee) return <Confirmation horsLigne={envoyee.horsLigne} surFin={surEnvoyee} />

  const categorie = saisie.categorie
  const lieu = saisie.lieu
  const commune = saisie.commune ? COMMUNES[saisie.commune as keyof typeof COMMUNES] : undefined
  const communeCourte = commune?.replace(/^Abidjan · /, '')
  const adresse = lieu ? composerAdresse(lieu.quartier ?? '', lieu.repere ?? '') : null

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (etape < DERNIERE_ETAPE) void suivant()
        else void soumettre(e)
      }}
      noValidate
      className="space-y-6"
    >
      <div ref={haut} className="scroll-mt-24">
        <Progression etape={etape} />
      </div>

      <div key={cle} className="animate-apparition space-y-5">
        {cle === 'service' && (
          <fieldset className="space-y-3">
            <legend className="sr-only">Quel service ?</legend>
            <div className="echelon grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
              {cles<Metier>(METIERS).map((metier) => {
                const champ = formulaire.register('categorie')
                return (
                  <TuileService
                    key={metier}
                    metier={metier}
                    selectionne={categorie === metier}
                    {...champ}
                    onChange={(e) => {
                      void champ.onChange(e)
                      setTimeout(() => allerA(1), 220)
                    }}
                  />
                )
              })}
            </div>
            {errors.categorie && (
              <p className="px-1 text-sm font-semibold text-destructive">{errors.categorie.message}</p>
            )}
          </fieldset>
        )}

        {cle === 'besoin' && (
          <>
            <div className="rounded-2xl bg-card p-4 shadow-carte sm:p-5">
              <ZoneTexte
                libelle="Que se passe-t-il ?"
                aide="Une ou deux phrases suffisent."
                placeholder="Ex. : l’évier fuit depuis hier"
                rows={4}
                maxLength={2000}
                erreur={errors.description?.message}
                {...formulaire.register('description')}
              />
            </div>
            <ChoixFichiers
              photos={photos}
              surPhotos={setPhotos}
              vocal={vocal}
              surVocal={setVocal}
              places={FICHIERS_MAX}
            />
          </>
        )}

        {cle === 'lieu' && (
          <>
            {saisie.avecLieu && (
              <ChampsLieu
                formulaire={partieLieu(formulaire)}
                surCommune={(c) =>
                  formulaire.setValue('commune', c, { shouldValidate: formulaire.formState.isSubmitted })
                }
              />
            )}
            <div className="space-y-4 rounded-2xl bg-card p-4 shadow-carte sm:p-5">
              <Choix
                libelle="Commune"
                options={COMMUNES}
                erreur={errors.commune?.message}
                {...formulaire.register('commune')}
              />
              <label className="flex cursor-pointer items-center gap-3 text-[15px] font-medium">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-primary"
                  {...formulaire.register('avecLieu')}
                />
                Indiquer le lieu exact maintenant
              </label>
            </div>
          </>
        )}

        {cle === 'urgence' && (
          <fieldset className="space-y-3">
            <legend className="sr-only">C’est urgent ?</legend>
            {cles<Urgence>(URGENCES).map((niveau) => (
              <TuileUrgence
                key={niveau}
                niveau={niveau}
                selectionne={saisie.urgence === niveau}
                {...formulaire.register('urgence')}
              />
            ))}
          </fieldset>
        )}

        {cle === 'recap' && (
          <ListeGroupee pied="Touchez une ligne pour la modifier.">
            <LigneListe
              visuel={categorie ? <TuileMetier metier={categorie} taille="sm" /> : undefined}
              titre={categorie ? METIERS[categorie] : '—'}
              sousTitre="Service"
              onClick={() => allerA(0)}
            />
            <LigneListe
              icone={Note}
              teinte="violet"
              titre={<span className="line-clamp-2">{saisie.description}</span>}
              sousTitre={
                [photos.length > 0 && `${photos.length} photo${photos.length > 1 ? 's' : ''}`, vocal && 'note vocale']
                  .filter(Boolean)
                  .join(' · ') || 'Sans photo'
              }
              onClick={() => allerA(1)}
            />
            <LigneListe
              icone={MapPin}
              teinte="bleu"
              titre={saisie.avecLieu ? (adresse ?? communeCourte ?? '—') : (communeCourte ?? '—')}
              sousTitre={
                saisie.avecLieu && lieu?.latitude != null && lieu.longitude != null
                  ? plusCodeAffiche(lieu.latitude, lieu.longitude, communeCourte)
                  : saisie.avecLieu
                    ? communeCourte
                    : 'Lieu exact plus tard'
              }
              onClick={() => allerA(2)}
            />
            {saisie.urgence && (
              <LigneListe
                icone={ICONES_URGENCE[saisie.urgence].icone}
                teinte={ICONES_URGENCE[saisie.urgence].teinte}
                titre={URGENCES[saisie.urgence].libelle}
                sousTitre="Urgence"
                onClick={() => allerA(3)}
              />
            )}
          </ListeGroupee>
        )}
      </div>

      <div className="space-y-3">
        {erreur && <Alerte>{erreur}</Alerte>}
        <div className="flex gap-3">
          {etape > 0 && (
            <Bouton
              variante="contour"
              taille="grande"
              onClick={() => allerA(etape - 1)}
              aria-label="Étape précédente"
              className="w-14 shrink-0 px-0"
            >
              <CaretLeft className="size-5" weight="bold" aria-hidden />
            </Bouton>
          )}
          {cle === 'recap' ? (
            <Bouton type="submit" variante="marque" taille="grande" className="flex-1" disabled={isSubmitting}>
              {isSubmitting ? 'Enregistrement…' : 'Envoyer la demande'}
              {!isSubmitting && <PaperPlaneTilt className="size-5" weight="fill" aria-hidden />}
            </Bouton>
          ) : (
            cle !== 'service' && (
              <Bouton type="submit" variante="principal" taille="grande" className="flex-1">
                Continuer
              </Bouton>
            )
          )}
        </div>
        {cle === 'recap' && (
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <WifiSlash className="size-3.5 shrink-0" aria-hidden />
            Sans réseau, elle part dès que la connexion revient.
          </p>
        )}
      </div>
    </form>
  )
}
