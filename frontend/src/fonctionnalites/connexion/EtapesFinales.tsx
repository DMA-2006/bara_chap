/** Les dernières étapes de l'inscription : le code secret, l'e-mail confirmé, puis la bienvenue. */
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle, EnvelopeSimple, LockKey } from '@phosphor-icons/react'
import { type CSSProperties, useState } from 'react'
import { createPortal } from 'react-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Gardien } from '@/composants/gardien/Gardien'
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
import './bienvenue.css'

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

/** Quelques confettis aux couleurs de la marque, qui tombent une seule fois. */
const CONFETTIS = [
  { gauche: '8%', couleur: 'bg-marque-1', delai: 0, tour: 1 },
  { gauche: '18%', couleur: 'bg-[#FFC53D]', delai: 0.25, tour: -1 },
  { gauche: '30%', couleur: 'bg-marque-3', delai: 0.1, tour: 1 },
  { gauche: '42%', couleur: 'bg-white', delai: 0.4, tour: -1 },
  { gauche: '55%', couleur: 'bg-marque-2', delai: 0.05, tour: 1 },
  { gauche: '66%', couleur: 'bg-[#FFC53D]', delai: 0.32, tour: -1 },
  { gauche: '78%', couleur: 'bg-marque-1', delai: 0.15, tour: 1 },
  { gauche: '90%', couleur: 'bg-marque-3', delai: 0.45, tour: -1 },
] as const

const ETAPES_PRESTATAIRE = [
  'Votre dossier : photo, pièce d’identité, réalisations',
  'BARA’CHAP vérifie',
  'Les clients arrivent',
]

/**
 * La fin de l'inscription, en pop-up : le Gardien saute de joie au-dessus de la carte et
 * souhaite la bienvenue dans sa bulle, quelques confettis tombent, un seul bouton pour entrer.
 */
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
  // Dans <body> : un ancêtre animé (transform) piégerait sinon cette couche « fixed » sous l'en-tête.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bienvenue"
      className="bienvenue-voile fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-[rgb(70_10_10/0.5)] p-3 backdrop-blur-md sm:items-center"
    >
      {CONFETTIS.map(({ gauche, couleur, delai, tour }) => (
        <span
          key={gauche}
          aria-hidden
          className={cn('bienvenue-confetti absolute -top-4 h-3.5 w-2 rounded-[2px]', couleur)}
          style={{ left: gauche, animationDelay: `${0.5 + delai}s`, '--tour': tour } as CSSProperties}
        />
      ))}

      <section className="bienvenue-carte relative w-full max-w-md rounded-[32px] bg-card px-6 pt-24 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center shadow-flottant">
        {/* Le Gardien passe au-dessus de la carte, sa bulle au-dessus de lui. */}
        <div className="absolute inset-x-0 -top-28 flex flex-col items-center">
          <h2
            id="bienvenue"
            className="bienvenue-bulle relative rounded-2xl bg-white px-4 py-2 text-[20px] font-extrabold tracking-tight text-foreground shadow-[0_12px_28px_-12px_rgb(0_0_0/0.45)] after:absolute after:-bottom-1.5 after:left-1/2 after:size-3 after:-translate-x-1/2 after:rotate-45 after:bg-white"
          >
            Bienvenue{prenom ? `, ${prenom}` : ''} !
          </h2>
          <Gardien humeur="content" className="-mt-1 size-36" />
        </div>

        <p className="text-[16px] leading-relaxed text-pretty text-muted-foreground">
          {saisie.client
            ? 'Votre compte est prêt. Dites-nous ce qu’il vous faut, on s’occupe du reste.'
            : 'Votre compte est prêt. Encore une étape avant vos premiers clients.'}
        </p>

        {saisie.prestataire && (
          <div className="mt-5 space-y-4 rounded-2xl bg-muted/50 p-5 text-left">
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

        <Bouton
          variante="marque"
          taille="grande"
          className="mt-6 h-14 w-full rounded-full text-[17px]"
          onClick={onContinuer}
          disabled={enCours}
        >
          {enCours ? 'Ouverture…' : libelle}
        </Bouton>
      </section>
    </div>,
    document.body,
  )
}
