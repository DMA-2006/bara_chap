/** Les dernières étapes de l'inscription : le code secret, l'e-mail confirmé, puis la bienvenue. */
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle, EnvelopeSimple, LockKey } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { CocheAnimee } from '@/composants/CocheAnimee'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { Pastille } from '@/composants/ui/pastille'
import { cn } from '@/lib/utils'

import { CadreEtape } from './CadreEtape'
import { champCode } from './code'
import { CodeEnvoye, RenvoiCode } from './code-par-courriel'
import { PaveCode } from './PaveCode'
import { type PropsEtape, refusCodeSecret, type Saisie } from './parcours-inscription'
import { classesChampCode } from './styles'

export function EtapeCodeSecret({ onSuivant, onRetour }: PropsEtape) {
  const [premier, setPremier] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const confirmer = premier !== null

  const surComplet = (saisi: string) => {
    if (!confirmer) {
      const refus = refusCodeSecret(saisi)
      setCode('')
      if (refus) setErreur(refus)
      else setPremier(saisi)
      return
    }
    if (saisi === premier) {
      onSuivant({ code_secret: saisi })
      return
    }
    setErreur('Les deux codes ne correspondent pas. Choisissez-le à nouveau.')
    setPremier(null)
    setCode('')
  }

  return (
    <CadreEtape
      key={confirmer ? 'confirmer' : 'choisir'}
      titre={confirmer ? 'Confirmez votre code secret' : 'Choisissez votre code secret'}
      intro={confirmer ? 'Encore une fois.' : '4 chiffres, rien que pour vous.'}
      icone={LockKey}
      teinte="jaune"
      sansBouton
      onRetour={() => {
        if (confirmer) {
          setPremier(null)
          setCode('')
        } else onRetour?.({})
      }}
      pourquoi="Il protège vos paiements. Ne le donnez à personne."
    >
      <PaveCode
        libelle={confirmer ? 'Confirmation du code secret' : 'Code secret'}
        valeur={code}
        onChange={(valeur) => {
          setCode(valeur)
          if (valeur) setErreur(null)
        }}
        onComplet={surComplet}
        erreur={erreur}
      />
    </CadreEtape>
  )
}

const schemaCode = z.object({ code: champCode })

export function EtapeVerification({
  email,
  adresseVerifiee,
  envoi,
  finalisation,
  onValider,
  onModifierEmail,
  onCorriger,
  onRetour,
}: {
  email: string
  /** L'adresse a déjà été confirmée (retour après une correction) : plus besoin de code. */
  adresseVerifiee: boolean
  envoi: { enCours: boolean; erreur: string | null; relancer: () => void }
  finalisation: { enCours: boolean; erreur: string | null }
  onValider: (code: string | null) => void
  onModifierEmail: () => void
  /** Présent quand le refus du back porte sur une étape précédente. */
  onCorriger?: (() => void) | undefined
  onRetour: () => void
}) {
  const formulaire = useForm({ resolver: zodResolver(schemaCode), defaultValues: { code: '' } })
  const erreurs = formulaire.formState.errors
  const blocErreur = finalisation.erreur && (
    <div className="space-y-3">
      <Alerte>{finalisation.erreur}</Alerte>
      {onCorriger && (
        <Bouton variante="doux" className="w-full" onClick={onCorriger}>
          Corriger mes informations
        </Bouton>
      )}
    </div>
  )

  if (adresseVerifiee) {
    return (
      <CadreEtape
        titre="Tout est prêt"
        intro={
          <>
            Votre adresse <strong className="text-foreground">{email}</strong> est confirmée.
          </>
        }
        icone={CheckCircle}
        teinte="vert"
        libelleSuivant={finalisation.enCours ? 'Création du compte…' : 'Créer mon compte'}
        enCours={finalisation.enCours}
        onRetour={onRetour}
        onSubmit={() => onValider(null)}
      >
        {blocErreur}
      </CadreEtape>
    )
  }

  return (
    <CadreEtape
      titre="Confirmez votre e-mail"
      intro={envoi.enCours ? `Envoi d’un code à ${email}…` : <CodeEnvoye email={email} />}
      icone={EnvelopeSimple}
      teinte="cyan"
      libelleSuivant={finalisation.enCours ? 'Création du compte…' : 'Créer mon compte'}
      enCours={finalisation.enCours || envoi.enCours}
      onRetour={onRetour}
      onSubmit={(e) => void formulaire.handleSubmit(({ code }) => onValider(code))(e)}
    >
      {envoi.erreur && (
        <div className="space-y-3">
          <Alerte>{envoi.erreur}</Alerte>
          <Bouton variante="doux" className="w-full" onClick={envoi.relancer}>
            Renvoyer le code
          </Bouton>
        </div>
      )}
      <Champ
        libelle="Code reçu"
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={6}
        placeholder="••••••"
        className={classesChampCode}
        erreur={erreurs.code?.message}
        {...formulaire.register('code')}
      />
      {blocErreur}
      <div className="space-y-1">
        <RenvoiCode email={email} />
        <Bouton variante="discret" className="w-full" onClick={onModifierEmail}>
          Modifier mon adresse e-mail
        </Bouton>
      </div>
    </CadreEtape>
  )
}

/** Les petits ronds de couleur qui entourent la coche de bienvenue. */
const CONFETTIS = [
  { position: 'top-1 left-6', couleur: 'bg-primary', delai: '0.35s' },
  { position: 'top-0 right-9', couleur: 'bg-[#FFB800]', delai: '0.42s' },
  { position: 'top-12 right-0', couleur: 'bg-[#0A84FF]', delai: '0.5s' },
  { position: 'bottom-3 right-5', couleur: 'bg-[#AF52DE]', delai: '0.38s' },
  { position: 'bottom-1 left-9', couleur: 'bg-[#34C759]', delai: '0.46s' },
  { position: 'top-16 left-0', couleur: 'bg-[#FF8A1F]', delai: '0.54s' },
] as const

const ETAPES_PRESTATAIRE = [
  'Votre dossier : photo, pièce d’identité, réalisations',
  'BARA’CHAP vérifie',
  'Les clients arrivent',
]

export function EcranBienvenue({
  saisie,
  enCours,
  onContinuer,
}: {
  saisie: Pick<Saisie, 'nom' | 'client' | 'prestataire'>
  enCours: boolean
  onContinuer: () => void
}) {
  const prenom = saisie.nom.trim().split(/\s+/)[0] ?? ''
  const libelle = saisie.client ? 'Accéder à mon espace' : 'Compléter mon dossier'
  return (
    <section className="animate-apparition space-y-7 pt-2 text-center" aria-labelledby="bienvenue">
      <div className="relative mx-auto flex size-36 items-center justify-center">
        <span aria-hidden className="absolute inset-3 rounded-full bg-succes/10" />
        {CONFETTIS.map(({ position, couleur, delai }) => (
          <span
            key={position}
            aria-hidden
            className={cn('absolute size-2.5 animate-ressort rounded-full', position, couleur)}
            style={{ animationDelay: delai }}
          />
        ))}
        <CocheAnimee taille={88} libelle="Compte créé" />
      </div>
      <div className="space-y-2">
        <h2 id="bienvenue" className="text-[30px] leading-tight font-bold tracking-tight">
          Bienvenue{prenom ? `, ${prenom}` : ''} !
        </h2>
        <p className="text-[15px] text-muted-foreground">
          {saisie.client ? 'Votre compte est prêt. Dites-nous ce qu’il vous faut.' : 'Votre compte est prêt.'}
        </p>
      </div>
      {saisie.prestataire && (
        <div className="space-y-4 rounded-2xl bg-muted/50 p-5 text-left">
          <Pastille ton="attention">Prestataire en attente de validation</Pastille>
          <ol className="space-y-3">
            {ETAPES_PRESTATAIRE.map((texte, i) => (
              <li key={texte} className="flex items-center gap-3 text-[15px] font-medium">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-white tabular-nums">
                  {i + 1}
                </span>
                {texte}
              </li>
            ))}
          </ol>
        </div>
      )}
      <Bouton taille="grande" className="w-full" onClick={onContinuer} disabled={enCours}>
        {enCours ? 'Ouverture…' : libelle}
      </Bouton>
    </section>
  )
}
