/**
 * Le compte qui envoie les e-mails (codes, devis, notifications), réglé par l'administrateur.
 * Le back vérifie la connexion au serveur avant d'enregistrer ; le mot de passe est chiffré et
 * n'est jamais renvoyé.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, Envelope, HardDrives, PaperPlaneTilt, WarningCircle } from '@phosphor-icons/react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { messageErreur } from '@/api/erreurs'
import { requeteMoi } from '@/api/moi'
import {
  CLE_REGLAGE_COURRIEL,
  enregistrerReglage,
  envoyerEssai,
  type ReglageCourriel as Reglage,
  requeteReglageCourriel,
} from '@/api/reglage-courriel'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Champ, Choix } from '@/composants/ui/champ'
import { ChampMotDePasse } from '@/composants/ui/champ-mot-de-passe'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { cn } from '@/lib/utils'
import { champCourriel, champTexte } from '@/lib/validation'

type Fournisseur = 'gmail' | 'brevo' | 'autre'

const FOURNISSEURS: readonly { valeur: Fournisseur; titre: string; detail: string }[] = [
  { valeur: 'gmail', titre: 'Gmail', detail: 'Le plus simple pour commencer' },
  { valeur: 'brevo', titre: 'Brevo', detail: 'Service d’envoi professionnel' },
  { valeur: 'autre', titre: 'Autre serveur', detail: 'Messagerie de votre domaine' },
]

const SECURITES = { starttls: 'STARTTLS (port 587)', ssl: 'SSL (port 465)' } as const

export function ReglageCourriel() {
  const { data: reglage, isPending, isError, error } = useQuery(requeteReglageCourriel)
  const entete = (
    <EnTetePage
      titre="Envoi des e-mails"
      sousTitre="Le compte d’où partent les codes de vérification, les devis et les notifications."
      retour={{ to: '/equipe/administration', libelle: 'Administration' }}
    />
  )
  if (isPending)
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {entete}
        <Chargement lignes={2} />
      </div>
    )
  if (isError)
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {entete}
        <Alerte>{messageErreur(error)}</Alerte>
      </div>
    )
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {entete}
      <Etat reglage={reglage} />
      <FormulaireReglage reglage={reglage} />
      {reglage.source !== 'aucune' && <EssaiEnvoi />}
    </div>
  )
}

function Etat({ reglage }: { reglage: Reglage }) {
  const ok = reglage.source !== 'aucune'
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3.5 rounded-3xl p-4 sm:p-5',
        ok ? 'bg-succes/12 text-succes-fonce' : 'bg-attention/18 text-attention-fonce',
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-2xl',
          ok ? 'bg-succes text-white' : 'bg-attention-fonce text-white',
        )}
      >
        {ok ? (
          <CheckCircle className="size-5" weight="fill" aria-hidden />
        ) : (
          <WarningCircle className="size-5" weight="fill" aria-hidden />
        )}
      </span>
      <p className="pt-2 text-sm leading-relaxed">
        {reglage.source === 'administration' && (
          <>
            Les e-mails partent de <strong>{reglage.expediteur_adresse}</strong>, au nom de «&nbsp;
            {reglage.expediteur_nom}&nbsp;».
          </>
        )}
        {reglage.source === 'serveur' && (
          <>
            Les e-mails partent du serveur <strong>{reglage.hote}</strong> réglé à l’installation. Un réglage enregistré
            ici le remplacera.
          </>
        )}
        {reglage.source === 'aucune' && (
          <>
            Aucun compte d’envoi : les codes d’inscription et de mot de passe n’arrivent pas. Réglez-en un ci-dessous.
          </>
        )}
      </p>
    </div>
  )
}

const schema = z
  .object({
    fournisseur: z.enum(['gmail', 'brevo', 'autre']),
    utilisateur: champTexte(254, "L'identifiant"),
    mot_de_passe: z.string().max(200),
    expediteur_nom: champTexte(80, "Le nom de l'expéditeur"),
    expediteur_adresse: z.string().trim(),
    hote: z.string().trim(),
    port: z.string().trim(),
    securite: z.enum(['starttls', 'ssl']),
  })
  .superRefine((saisie, ctx) => {
    if (saisie.fournisseur === 'gmail' && !champCourriel.safeParse(saisie.utilisateur).success)
      ctx.addIssue({ code: 'custom', path: ['utilisateur'], message: 'Adresse Gmail attendue' })
    if (saisie.fournisseur !== 'gmail' && !champCourriel.safeParse(saisie.expediteur_adresse).success)
      ctx.addIssue({ code: 'custom', path: ['expediteur_adresse'], message: 'Adresse e-mail attendue' })
    if (saisie.fournisseur === 'autre') {
      if (!saisie.hote) ctx.addIssue({ code: 'custom', path: ['hote'], message: 'Le serveur est obligatoire' })
      const port = Number(saisie.port)
      if (!Number.isInteger(port) || port < 1 || port > 65535)
        ctx.addIssue({ code: 'custom', path: ['port'], message: 'Port entre 1 et 65535' })
    }
  })

type Saisie = z.infer<typeof schema>

function versLeBack(saisie: Saisie) {
  const commun = {
    fournisseur: saisie.fournisseur,
    utilisateur: saisie.utilisateur.trim(),
    mot_de_passe: saisie.mot_de_passe,
    expediteur_nom: saisie.expediteur_nom,
  }
  if (saisie.fournisseur === 'gmail') return commun
  const avecAdresse = { ...commun, expediteur_adresse: saisie.expediteur_adresse }
  if (saisie.fournisseur === 'brevo') return avecAdresse
  return { ...avecAdresse, hote: saisie.hote, port: Number(saisie.port), securite: saisie.securite }
}

function FormulaireReglage({ reglage }: { reglage: Reglage }) {
  const clientRequetes = useQueryClient()
  const enregistre = reglage.source === 'administration'
  const formulaire = useForm<Saisie>({
    resolver: zodResolver(schema),
    defaultValues: {
      fournisseur: enregistre ? (reglage.fournisseur ?? 'gmail') : 'gmail',
      utilisateur: enregistre ? (reglage.utilisateur ?? '') : '',
      mot_de_passe: '',
      expediteur_nom: reglage.expediteur_nom ?? 'BARA’CHAP',
      expediteur_adresse: enregistre ? (reglage.expediteur_adresse ?? '') : '',
      hote: enregistre && reglage.fournisseur === 'autre' ? (reglage.hote ?? '') : '',
      port: enregistre && reglage.fournisseur === 'autre' ? String(reglage.port ?? '') : '587',
      securite: reglage.securite ?? 'starttls',
    },
  })
  const enregistrement = useMutation({
    mutationFn: (saisie: Saisie) => {
      if (!saisie.mot_de_passe && !enregistre) throw new Error('Le mot de passe est obligatoire')
      return enregistrerReglage(versLeBack(saisie))
    },
    onSuccess: (lu) => {
      clientRequetes.setQueryData(CLE_REGLAGE_COURRIEL, lu)
      formulaire.resetField('mot_de_passe')
    },
  })
  const fournisseur = useWatch({ control: formulaire.control, name: 'fournisseur' })
  const erreurs = formulaire.formState.errors
  const soumettre = formulaire.handleSubmit((saisie) => enregistrement.mutateAsync(saisie))
  const aideMotDePasse = enregistre ? 'Laissez vide pour garder celui déjà enregistré.' : undefined

  return (
    <Carte className="p-0 sm:p-0">
      <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-5 p-5 sm:p-6">
        <h2 className="text-[17px] font-bold">Compte d’envoi</h2>
        <div role="radiogroup" aria-label="Fournisseur" className="grid gap-3 sm:grid-cols-3">
          {FOURNISSEURS.map(({ valeur, titre, detail }) => {
            const choisi = fournisseur === valeur
            return (
              <button
                key={valeur}
                type="button"
                role="radio"
                aria-checked={choisi}
                onClick={() => formulaire.setValue('fournisseur', valeur)}
                className={cn(
                  'flex flex-row items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:items-start sm:p-4',
                  choisi ? 'border-primary bg-primary-doux' : 'border-transparent bg-muted/60 hover:bg-muted',
                )}
              >
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-2xl',
                    choisi ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground',
                  )}
                >
                  {valeur === 'autre' ? (
                    <HardDrives className="size-[18px]" aria-hidden />
                  ) : (
                    <Envelope className="size-[18px]" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 space-y-0.5">
                  <span className="block font-bold">{titre}</span>
                  <span className="block text-xs text-muted-foreground">{detail}</span>
                </span>
              </button>
            )
          })}
        </div>

        {fournisseur === 'gmail' && <AideGmail />}

        {fournisseur === 'autre' && (
          <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
            <Champ
              libelle="Serveur SMTP"
              placeholder="mail.exemple.ci"
              erreur={erreurs.hote?.message}
              {...formulaire.register('hote')}
            />
            <Champ libelle="Port" inputMode="numeric" erreur={erreurs.port?.message} {...formulaire.register('port')} />
            <div className="sm:col-span-2">
              <Choix libelle="Sécurité" options={SECURITES} {...formulaire.register('securite')} />
            </div>
          </div>
        )}

        <Champ
          libelle={
            fournisseur === 'gmail'
              ? 'Adresse Gmail'
              : fournisseur === 'brevo'
                ? 'Identifiant SMTP Brevo'
                : 'Identifiant'
          }
          type={fournisseur === 'gmail' ? 'email' : 'text'}
          autoComplete="off"
          erreur={erreurs.utilisateur?.message}
          {...formulaire.register('utilisateur')}
        />
        <ChampMotDePasse
          libelle={
            fournisseur === 'gmail'
              ? 'Mot de passe d’application'
              : fournisseur === 'brevo'
                ? 'Clé SMTP'
                : 'Mot de passe'
          }
          autoComplete="new-password"
          aide={aideMotDePasse}
          erreur={erreurs.mot_de_passe?.message}
          {...formulaire.register('mot_de_passe')}
        />
        {fournisseur !== 'gmail' && (
          <Champ
            libelle="Adresse d’expédition"
            type="email"
            placeholder="ne-pas-repondre@votre-domaine.ci"
            aide={fournisseur === 'brevo' ? 'Une adresse validée dans votre compte Brevo.' : undefined}
            erreur={erreurs.expediteur_adresse?.message}
            {...formulaire.register('expediteur_adresse')}
          />
        )}
        <Champ
          libelle="Nom affiché aux destinataires"
          erreur={erreurs.expediteur_nom?.message}
          {...formulaire.register('expediteur_nom')}
        />

        {enregistrement.isError && <Alerte>{messageErreur(enregistrement.error)}</Alerte>}
        {enregistrement.isSuccess && (
          <p role="status" className="rounded-2xl bg-succes/12 px-4 py-3 text-sm font-medium text-succes-fonce">
            Connexion vérifiée et réglage enregistré.
          </p>
        )}
        <Bouton type="submit" className="w-full" disabled={enregistrement.isPending}>
          {enregistrement.isPending ? 'Vérification de la connexion…' : 'Vérifier et enregistrer'}
        </Bouton>
      </form>
    </Carte>
  )
}

function AideGmail() {
  return (
    <ol className="list-decimal space-y-2 rounded-2xl bg-info/12 p-4 pl-9 text-sm leading-relaxed text-info-fonce marker:font-bold">
      <li>Utilisez une adresse Gmail dédiée à BARA’CHAP, par exemple barachap.ci@gmail.com.</li>
      <li>Dans son compte Google, activez la validation en deux étapes.</li>
      <li>
        Ouvrez{' '}
        <a
          href="https://myaccount.google.com/apppasswords"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary underline"
        >
          Mots de passe des applications
        </a>
        , créez-en un nommé «&nbsp;BARA’CHAP&nbsp;» et collez ici les 16 lettres.
      </li>
    </ol>
  )
}

const schemaEssai = z.object({ destinataire: champCourriel })

function EssaiEnvoi() {
  const { data: moi } = useQuery(requeteMoi)
  const formulaire = useForm({
    resolver: zodResolver(schemaEssai),
    values: { destinataire: moi?.utilisateur.email ?? '' },
  })
  const essai = useMutation({ mutationFn: (destinataire: string) => envoyerEssai(destinataire) })
  const soumettre = formulaire.handleSubmit(({ destinataire }) => essai.mutateAsync(destinataire))

  return (
    <Carte className="p-0 sm:p-0">
      <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4 p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="text-[17px] font-bold">Essayer l’envoi</h2>
          <p className="text-sm text-muted-foreground">Un e-mail de test part tout de suite à cette adresse.</p>
        </div>
        <Champ
          libelle="Destinataire"
          type="email"
          erreur={formulaire.formState.errors.destinataire?.message}
          {...formulaire.register('destinataire')}
        />
        {essai.isError && <Alerte>{messageErreur(essai.error)}</Alerte>}
        {essai.isSuccess && (
          <p role="status" className="rounded-2xl bg-succes/12 px-4 py-3 text-sm font-medium text-succes-fonce">
            {essai.data.detail}. Regardez aussi dans les courriers indésirables.
          </p>
        )}
        <Bouton type="submit" variante="contour" className="w-full" disabled={essai.isPending}>
          <PaperPlaneTilt className="size-4" aria-hidden /> {essai.isPending ? 'Envoi…' : 'Envoyer un e-mail de test'}
        </Bouton>
      </form>
    </Carte>
  )
}
