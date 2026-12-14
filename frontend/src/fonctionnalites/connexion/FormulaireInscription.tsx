/**
 * Création de compte, en trois étapes :
 *
 * 1. adresse e-mail → POST /auth/code (un code à 6 chiffres part par e-mail) ;
 * 2. code → POST /auth/verifier : l'adresse est vérifiée (jeton_inscription) ;
 * 3. fiche et mot de passe → POST /auth/inscription ou /auth/inscription-reparateur.
 *
 * Si l'adresse a déjà un compte, l'étape 2 connecte directement.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Building2, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { api, exiger } from '@/api/client'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { cn } from '@/lib/utils'
import { champCourriel } from '@/lib/validation'

import { champCode, useEnvoiCode } from './code'
import { CodeEnvoye, RenvoiCode } from './code-par-courriel'
import { InscriptionClient } from './InscriptionClient'
import { InscriptionReparateur } from './InscriptionReparateur'

export type Profil = 'client' | 'reparateur'

type Etape = { nom: 'courriel' } | { nom: 'code'; email: string } | { nom: 'fiche'; jeton: string }

const ETAPES = ['Adresse e-mail', 'Vérification', 'Votre compte'] as const
const RANG: Readonly<Record<Etape['nom'], number>> = { courriel: 0, code: 1, fiche: 2 }

export function FormulaireInscription({
  profil,
  onProfil,
  onConnecte,
}: {
  profil: Profil
  onProfil: (profil: Profil) => void
  onConnecte: (jeton: string) => Promise<void>
}) {
  const [etape, setEtape] = useState<Etape>({ nom: 'courriel' })

  return (
    <div className="space-y-6">
      <Progression rang={RANG[etape.nom]} />
      {etape.nom === 'courriel' && (
        <>
          <ChoixProfil profil={profil} onProfil={onProfil} />
          <EtapeCourriel onCodeEnvoye={(email) => setEtape({ nom: 'code', email })} />
        </>
      )}
      {etape.nom === 'code' && (
        <EtapeCode
          email={etape.email}
          onVerifiee={(jeton) => setEtape({ nom: 'fiche', jeton })}
          onConnecte={onConnecte}
          onChangerAdresse={() => setEtape({ nom: 'courriel' })}
        />
      )}
      {etape.nom === 'fiche' &&
        (profil === 'client' ? (
          <InscriptionClient jetonInscription={etape.jeton} onConnecte={onConnecte} />
        ) : (
          <InscriptionReparateur jetonInscription={etape.jeton} onConnecte={onConnecte} />
        ))}
    </div>
  )
}

function Progression({ rang }: { rang: number }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Étapes de l’inscription">
      {ETAPES.map((libelle, i) => (
        <li key={libelle} aria-current={i === rang ? 'step' : undefined} className="space-y-1.5">
          <span className={cn('block h-1.5 rounded-full', i <= rang ? 'bg-primary' : 'bg-muted')} />
          <span className={cn('block text-xs', i === rang ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
            {libelle}
          </span>
        </li>
      ))}
    </ol>
  )
}

const PROFILS = [
  { valeur: 'client', titre: 'Entreprise', detail: 'Je signale des pannes', Icone: Building2 },
  { valeur: 'reparateur', titre: 'Réparateur', detail: 'Je fais des chantiers', Icone: Wrench },
] as const

function ChoixProfil({ profil, onProfil }: { profil: Profil; onProfil: (profil: Profil) => void }) {
  return (
    <div role="radiogroup" aria-label="Vous êtes" className="grid grid-cols-2 gap-3">
      {PROFILS.map(({ valeur, titre, detail, Icone }) => {
        const choisi = profil === valeur
        return (
          <button
            key={valeur}
            type="button"
            role="radio"
            aria-checked={choisi}
            onClick={() => onProfil(valeur)}
            className={cn(
              'flex flex-col items-start gap-2 rounded-2xl border-2 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              choisi ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40',
            )}
          >
            <span
              className={cn(
                'flex size-9 items-center justify-center rounded-full',
                choisi ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              <Icone className="size-4" aria-hidden />
            </span>
            <span className="font-semibold">{titre}</span>
            <span className="text-xs text-muted-foreground">{detail}</span>
          </button>
        )
      })}
    </div>
  )
}

const schemaCourriel = z.object({ email: champCourriel })

function EtapeCourriel({ onCodeEnvoye }: { onCodeEnvoye: (email: string) => void }) {
  const formulaire = useForm({ resolver: zodResolver(schemaCourriel), defaultValues: { email: '' } })
  const envoi = useEnvoiCode()

  const soumettre = formulaire.handleSubmit(async ({ email }) => {
    await envoi.mutateAsync(email)
    onCodeEnvoye(email)
  })

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <Champ
        libelle="Adresse e-mail"
        type="email"
        autoComplete="email"
        inputMode="email"
        aide="Nous y envoyons un code pour vérifier qu’elle est bien à vous."
        erreur={formulaire.formState.errors.email?.message}
        {...formulaire.register('email')}
      />
      {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
      <Bouton type="submit" className="w-full" disabled={envoi.isPending}>
        {envoi.isPending ? 'Envoi…' : 'Continuer'}
      </Bouton>
    </form>
  )
}

const schemaCode = z.object({ code: champCode })

function EtapeCode({
  email,
  onVerifiee,
  onConnecte,
  onChangerAdresse,
}: {
  email: string
  onVerifiee: (jetonInscription: string) => void
  onConnecte: (jeton: string) => Promise<void>
  onChangerAdresse: () => void
}) {
  const formulaire = useForm({ resolver: zodResolver(schemaCode), defaultValues: { code: '' } })
  const verification = useMutation({
    mutationFn: (code: string) => exiger(api.POST('/api/v1/auth/verifier', { body: { email, code } })),
  })

  const soumettre = formulaire.handleSubmit(async ({ code }) => {
    const reponse = await verification.mutateAsync(code)
    // Adresse déjà inscrite : le code vaut connexion.
    if ('jeton_inscription' in reponse) onVerifiee(reponse.jeton_inscription)
    else await onConnecte(reponse.jeton)
  })

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <CodeEnvoye email={email} />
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
        {verification.isPending ? 'Vérification…' : 'Vérifier'}
      </Bouton>
      <RenvoiCode email={email} />
      <Bouton variante="discret" className="w-full" onClick={onChangerAdresse}>
        Changer d’adresse e-mail
      </Bouton>
    </form>
  )
}
