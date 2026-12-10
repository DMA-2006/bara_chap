/**
 * Connexion par code reçu par e-mail, puis inscription si l'adresse est nouvelle.
 *
 * 1. POST /auth/code         → le code part par e-mail
 * 2. POST /auth/verifier     → jeton (compte existant) ou jeton_inscription (adresse nouvelle)
 * 3. POST /auth/inscription  → compte client créé, jeton
 *    ou POST /auth/inscription-reparateur → candidature de réparateur créée, jeton
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { api, exiger } from '@/api/client'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ, Choix } from '@/composants/ui/champ'
import { ouvrirSession } from '@/lib/session'
import { cn } from '@/lib/utils'
import { COMMUNES, champCommune, champCourriel, champTelephone, champTexte } from '@/lib/validation'

import { InscriptionReparateur } from './InscriptionReparateur'

export type Profil = 'client' | 'reparateur'

type Etape = { nom: 'courriel' } | { nom: 'code'; email: string } | { nom: 'inscription'; jeton: string }

export function FormulaireConnexion({
  onConnecte,
  profil = 'client',
}: {
  onConnecte: () => void | Promise<void>
  /** Formulaire proposé si l'adresse est nouvelle. */
  profil?: Profil
}) {
  const [etape, setEtape] = useState<Etape>({ nom: 'courriel' })

  const connecter = async (jeton: string) => {
    await ouvrirSession(jeton)
    await onConnecte()
  }

  switch (etape.nom) {
    case 'courriel':
      return <EtapeCourriel onCodeEnvoye={(email) => setEtape({ nom: 'code', email })} />
    case 'code':
      return (
        <EtapeCode
          email={etape.email}
          onConnecte={connecter}
          onInscription={(jeton) => setEtape({ nom: 'inscription', jeton })}
          onChangerAdresse={() => setEtape({ nom: 'courriel' })}
        />
      )
    case 'inscription':
      return <EtapeInscription jetonInscription={etape.jeton} onConnecte={connecter} profilInitial={profil} />
  }
}

const PROFILS: Readonly<Record<Profil, string>> = { client: 'Une entreprise', reparateur: 'Un réparateur' }

function EtapeInscription({
  jetonInscription,
  onConnecte,
  profilInitial,
}: {
  jetonInscription: string
  onConnecte: (jeton: string) => Promise<void>
  profilInitial: Profil
}) {
  const [profil, setProfil] = useState(profilInitial)
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Vous êtes" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {(Object.entries(PROFILS) as [Profil, string][]).map(([valeur, texte]) => (
          <button
            key={valeur}
            type="button"
            role="radio"
            aria-checked={profil === valeur}
            onClick={() => setProfil(valeur)}
            className={cn(
              'h-10 rounded-md text-sm',
              profil === valeur ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground',
            )}
          >
            {texte}
          </button>
        ))}
      </div>
      {profil === 'client' ? (
        <InscriptionClient jetonInscription={jetonInscription} onConnecte={onConnecte} />
      ) : (
        <InscriptionReparateur jetonInscription={jetonInscription} onConnecte={onConnecte} />
      )}
    </div>
  )
}

const schemaCourriel = z.object({ email: champCourriel })

function EtapeCourriel({ onCodeEnvoye }: { onCodeEnvoye: (email: string) => void }) {
  const formulaire = useForm({ resolver: zodResolver(schemaCourriel), defaultValues: { email: '' } })
  const envoi = useMutation({
    mutationFn: (email: string) => exiger(api.POST('/api/v1/auth/code', { body: { email } })),
  })

  const soumettre = formulaire.handleSubmit(async ({ email }) => {
    await envoi.mutateAsync(email)
    onCodeEnvoye(email)
  })

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground">Nous vous envoyons un code de connexion par e-mail.</p>
      <Champ
        libelle="Adresse e-mail"
        type="email"
        autoComplete="email"
        inputMode="email"
        erreur={formulaire.formState.errors.email?.message}
        {...formulaire.register('email')}
      />
      {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
      <Bouton type="submit" className="w-full" disabled={envoi.isPending}>
        {envoi.isPending ? 'Envoi…' : 'Recevoir un code'}
      </Bouton>
    </form>
  )
}

/**
 * En développement, le back envoie les codes à Mailpit (docker compose du back) : sans cette
 * indication, on attend un e-mail qui n'arrivera jamais dans sa vraie boîte.
 */
const BOITE_DE_DEVELOPPEMENT = import.meta.env.DEV ? 'http://127.0.0.1:8026' : undefined
// Depuis un téléphone, 127.0.0.1 désigne le téléphone : la boîte se lit sur l'ordinateur.
const surCetOrdinateur = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

const schemaCode = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, { error: 'Le code a 6 chiffres' }),
})

/** Le back refuse un nouveau code avant 60 s : le bouton attend la même durée. */
const DELAI_RENVOI_SECONDES = 60

function RenvoiCode({ email }: { email: string }) {
  const [attente, setAttente] = useState(DELAI_RENVOI_SECONDES)
  useEffect(() => {
    if (attente <= 0) return
    const minuterie = window.setTimeout(() => setAttente((s) => s - 1), 1000)
    return () => window.clearTimeout(minuterie)
  }, [attente])
  const renvoi = useMutation({
    mutationFn: () => exiger(api.POST('/api/v1/auth/code', { body: { email } })),
    onSuccess: () => setAttente(DELAI_RENVOI_SECONDES),
  })

  return (
    <div className="space-y-2 text-center">
      {renvoi.isSuccess && attente > 0 && <p className="text-sm text-emerald-700">Nouveau code envoyé.</p>}
      {renvoi.isError && <Alerte>{messageErreur(renvoi.error)}</Alerte>}
      <Bouton
        variante="contour"
        className="w-full"
        onClick={() => renvoi.mutate()}
        disabled={attente > 0 || renvoi.isPending}
      >
        {attente > 0 ? `Renvoyer le code dans ${attente} s` : renvoi.isPending ? 'Envoi…' : 'Renvoyer le code'}
      </Bouton>
    </div>
  )
}

function EtapeCode({
  email,
  onConnecte,
  onInscription,
  onChangerAdresse,
}: {
  email: string
  onConnecte: (jeton: string) => Promise<void>
  onInscription: (jetonInscription: string) => void
  onChangerAdresse: () => void
}) {
  const formulaire = useForm({ resolver: zodResolver(schemaCode), defaultValues: { code: '' } })
  const verification = useMutation({
    mutationFn: (code: string) => exiger(api.POST('/api/v1/auth/verifier', { body: { email, code } })),
  })

  const soumettre = formulaire.handleSubmit(async ({ code }) => {
    const reponse = await verification.mutateAsync(code)
    if ('jeton_inscription' in reponse) onInscription(reponse.jeton_inscription)
    else await onConnecte(reponse.jeton)
  })

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Code envoyé à <strong className="text-foreground">{email}</strong>. Il reste valable 5 minutes.
      </p>
      {BOITE_DE_DEVELOPPEMENT && (
        <Alerte ton="info">
          En local, aucun e-mail ne part vraiment : le code arrive dans la boîte de test{' '}
          {surCetOrdinateur() ? (
            <a className="font-medium underline" href={BOITE_DE_DEVELOPPEMENT} target="_blank" rel="noreferrer">
              127.0.0.1:8026
            </a>
          ) : (
            <strong>127.0.0.1:8026, à ouvrir sur l’ordinateur qui fait tourner BARA’CHAP</strong>
          )}
          .
        </Alerte>
      )}
      <Champ
        libelle="Code reçu"
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={6}
        erreur={formulaire.formState.errors.code?.message}
        {...formulaire.register('code')}
      />
      {verification.isError && <Alerte>{messageErreur(verification.error)}</Alerte>}
      <Bouton type="submit" className="w-full" disabled={verification.isPending}>
        {verification.isPending ? 'Vérification…' : 'Se connecter'}
      </Bouton>
      <RenvoiCode email={email} />
      <Bouton variante="discret" className="w-full" onClick={onChangerAdresse}>
        Changer d’adresse e-mail
      </Bouton>
    </form>
  )
}

const schemaInscription = z.object({
  nom: champTexte(120, 'Votre nom'),
  telephone: champTelephone,
  entreprise: z.object({
    nom: champTexte(160, "Le nom de l'entreprise"),
    commune: champCommune,
    adresse: champTexte(300, "L'adresse"),
    contact_facturation: champTexte(200, 'Le contact de facturation'),
  }),
})

type SaisieInscription = z.input<typeof schemaInscription>

function InscriptionClient({
  jetonInscription,
  onConnecte,
}: {
  jetonInscription: string
  onConnecte: (jeton: string) => Promise<void>
}) {
  const formulaire = useForm<SaisieInscription, unknown, z.output<typeof schemaInscription>>({
    resolver: zodResolver(schemaInscription),
    defaultValues: {
      nom: '',
      telephone: '',
      entreprise: {
        nom: '',
        commune: '' as SaisieInscription['entreprise']['commune'],
        adresse: '',
        contact_facturation: '',
      },
    },
  })
  const inscription = useMutation({
    mutationFn: (donnees: z.output<typeof schemaInscription>) =>
      exiger(api.POST('/api/v1/auth/inscription', { body: { jeton_inscription: jetonInscription, ...donnees } })),
  })

  const soumettre = formulaire.handleSubmit(async (donnees) => {
    const reponse = await inscription.mutateAsync(donnees)
    await onConnecte(reponse.jeton)
  })
  const erreurs = formulaire.formState.errors

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground">Première connexion : présentez-vous et votre entreprise.</p>
      <Champ libelle="Votre nom" autoComplete="name" erreur={erreurs.nom?.message} {...formulaire.register('nom')} />
      <Champ
        libelle="Téléphone"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        aide="Mobile ivoirien, par exemple 07 00 00 00 00"
        erreur={erreurs.telephone?.message}
        {...formulaire.register('telephone')}
      />
      <Champ
        libelle="Entreprise"
        autoComplete="organization"
        erreur={erreurs.entreprise?.nom?.message}
        {...formulaire.register('entreprise.nom')}
      />
      <Choix
        libelle="Commune"
        options={COMMUNES}
        erreur={erreurs.entreprise?.commune?.message}
        {...formulaire.register('entreprise.commune')}
      />
      <Champ
        libelle="Adresse"
        autoComplete="street-address"
        erreur={erreurs.entreprise?.adresse?.message}
        {...formulaire.register('entreprise.adresse')}
      />
      <Champ
        libelle="Contact de facturation"
        aide="Personne ou service à qui adresser les factures"
        erreur={erreurs.entreprise?.contact_facturation?.message}
        {...formulaire.register('entreprise.contact_facturation')}
      />
      {inscription.isError && <Alerte>{messageErreur(inscription.error)}</Alerte>}
      <Bouton type="submit" className="w-full" disabled={inscription.isPending}>
        {inscription.isPending ? 'Création…' : 'Créer mon compte'}
      </Bouton>
    </form>
  )
}
