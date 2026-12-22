/**
 * Création de compte, en étapes courtes (une question à la fois, comme Wave) :
 *
 * 1. Particulier ou Entreprise ;
 * 2. trouver des prestataires et/ou proposer ses services ;
 * 3. nom, téléphone, e-mail, mot de passe ;
 * 4. commune (+ quartier pour un client, + nom d'une entreprise cliente) ;
 * 5. pour un prestataire : services et communes, puis Mobile Money et référence ;
 * 6. code secret à 4 chiffres, confirmé ;
 * 7. le code reçu par e-mail : POST /auth/code (en arrivant sur l'étape), POST /auth/verifier,
 *    puis POST /auth/creer-compte ; enfin l'écran de bienvenue.
 *
 * Avec « Continuer avec Google » (première étape, ou depuis la page Connexion), l'adresse est
 * déjà vérifiée par Google : l'e-mail et le nom sont pré-remplis et l'étape 7 ne demande aucun
 * code (tant que l'adresse ne change pas).
 *
 * Le jeton d'inscription n'est consommé que si le compte est créé : après un refus, on corrige
 * l'étape en cause et on recrée le compte sans nouveau code (tant que l'adresse ne change pas).
 * Si l'adresse a déjà un compte, le code vaut connexion.
 */
import { GoogleLogo } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { ErreurApi, messageErreur } from '@/api/erreurs'
import { creerCompte, verifierCode } from '@/api/inscription'
import { ouvrirSession } from '@/lib/session'

import { BoutonGoogle } from './BoutonGoogle'
import { Progression } from './CadreEtape'
import { useEnvoiCode } from './code'
import { EcranBienvenue, EtapeCodeSecret, EtapeVerification } from './EtapesFinales'
import {
  EtapeIdentite,
  EtapeLieu,
  EtapeObjectifs,
  EtapePaiement,
  EtapeProfil,
  EtapeServices,
} from './EtapesInscription'
import { garderInscriptionGoogle, type InscriptionGoogle, lireInscriptionGoogle } from './google'
import {
  corpsCreation,
  etapeACorriger,
  etapesDuParcours,
  type NomEtape,
  type PropsEtape,
  type Saisie,
  saisieInitiale,
} from './parcours-inscription'

const ETAPES_SIMPLES = {
  profil: EtapeProfil,
  objectifs: EtapeObjectifs,
  identite: EtapeIdentite,
  lieu: EtapeLieu,
  services: EtapeServices,
  paiement: EtapePaiement,
  code_secret: EtapeCodeSecret,
} satisfies Record<Exclude<NomEtape, 'verification'>, (props: PropsEtape) => unknown>

type Fin = { connexion: string } | { inscrit: string }

export function FormulaireInscription({
  prestataire = false,
  onConnecte,
}: {
  /** Pré-coche « Proposer mes services » (lien « Proposer mes services » de l'accueil). */
  prestataire?: boolean
  onConnecte: (jeton: string) => Promise<void>
}) {
  /** Venu de « Continuer avec Google » sur la page Connexion : adresse déjà vérifiée. */
  const [depuisConnexion] = useState(lireInscriptionGoogle)
  const [saisie, setSaisie] = useState(() => avecGoogle(saisieInitiale({ prestataire }), depuisConnexion))
  const [etape, setEtape] = useState<NomEtape>('profil')
  /** Adresse dont le code a déjà été demandé, et jeton d'inscription une fois le code vérifié. */
  const [codeDemandePour, setCodeDemandePour] = useState<string | null>(null)
  const [verifiee, setVerifiee] = useState<{ email: string; jeton: string } | null>(() =>
    depuisConnexion ? { email: depuisConnexion.email, jeton: depuisConnexion.jeton } : null,
  )
  /** Adresse confirmée par Google (et non par un code). */
  const [parGoogle, setParGoogle] = useState(depuisConnexion?.email ?? null)
  const [inscrit, setInscrit] = useState<string | null>(null)

  // Lue une seule fois : revenir plus tard sur la page repart de zéro.
  useEffect(() => garderInscriptionGoogle(null), [])

  const envoi = useEnvoiCode()
  const ouverture = useMutation({ mutationFn: (jeton: string) => onConnecte(jeton) })
  const finalisation = useMutation({
    mutationFn: async (code: string | null): Promise<Fin> => {
      let jeton = verifiee?.email === saisie.email ? verifiee.jeton : null
      if (jeton === null) {
        const reponse = await verifierCode(saisie.email, code ?? '')
        // Adresse déjà inscrite : le code vaut connexion.
        if (!('jeton_inscription' in reponse)) return { connexion: reponse.jeton }
        jeton = reponse.jeton_inscription
        setVerifiee({ email: saisie.email, jeton })
      }
      const compte = await creerCompte(corpsCreation(saisie, jeton))
      await ouvrirSession(compte.jeton)
      return { inscrit: compte.jeton }
    },
    onSuccess: async (fin) => {
      if ('connexion' in fin) await onConnecte(fin.connexion)
      else setInscrit(fin.inscrit)
    },
    onError: (erreur) => {
      // Jeton expiré ou déjà utilisé : il faut un nouveau code.
      if (erreur instanceof ErreurApi && erreur.code === 'inscription_expiree') setVerifiee(null)
    },
  })

  const etapes = etapesDuParcours(saisie)
  const rang = etapes.indexOf(etape)

  if (inscrit !== null) {
    return (
      <EcranBienvenue saisie={saisie} enCours={ouverture.isPending} onContinuer={() => ouverture.mutate(inscrit)} />
    )
  }

  const demanderCode = (email: string) => {
    setCodeDemandePour(email)
    envoi.mutate(email)
  }

  const aller = (suivante: NomEtape) => {
    finalisation.reset()
    setEtape(suivante)
  }

  const onSuivant = (partiel: Partial<Saisie>) => {
    const suite = { ...saisie, ...partiel }
    setSaisie(suite)
    const liste = etapesDuParcours(suite)
    const prochaine = liste[liste.indexOf(etape) + 1] ?? 'verification'
    const dejaVerifiee = verifiee?.email === suite.email
    if (prochaine === 'verification' && !dejaVerifiee && codeDemandePour !== suite.email) demanderCode(suite.email)
    aller(prochaine)
  }

  const onRetour = (partiel: Partial<Saisie>) => {
    setSaisie({ ...saisie, ...partiel })
    aller(etapes[Math.max(rang - 1, 0)] ?? 'profil')
  }

  const aCorriger = finalisation.isError ? etapeACorriger(finalisation.error) : null
  const confirmeeParGoogle = parGoogle !== null && parGoogle === saisie.email && verifiee?.email === parGoogle

  const surGoogle = (inscription: InscriptionGoogle) => {
    setSaisie((avant) => avecGoogle(avant, inscription))
    setVerifiee({ email: inscription.email, jeton: inscription.jeton })
    setParGoogle(inscription.email)
  }

  return (
    <div className="space-y-7">
      <Progression rang={rang} total={etapes.length} />
      {confirmeeParGoogle && (
        <p className="flex items-center gap-2.5 rounded-2xl bg-succes/10 px-4 py-3 text-[13px] leading-snug font-medium text-succes-fonce">
          <GoogleLogo className="size-[18px] shrink-0" weight="bold" aria-hidden />
          <span className="min-w-0 break-words">
            Adresse confirmée avec Google : <strong className="font-semibold">{saisie.email}</strong>
          </span>
        </p>
      )}
      {etape === 'verification' ? (
        <EtapeVerification
          email={saisie.email}
          adresseVerifiee={verifiee?.email === saisie.email}
          envoi={{
            enCours: envoi.isPending,
            erreur: envoi.isError ? messageErreur(envoi.error) : null,
            relancer: () => demanderCode(saisie.email),
          }}
          finalisation={{
            enCours: finalisation.isPending,
            erreur: finalisation.isError ? messageErreur(finalisation.error) : null,
          }}
          onValider={(code) => finalisation.mutate(code)}
          onModifierEmail={() => aller('identite')}
          onCorriger={aCorriger ? () => aller(aCorriger) : undefined}
          onRetour={() => onRetour({})}
        />
      ) : (
        <EtapeCourante
          key={etape}
          etape={etape}
          saisie={saisie}
          onSuivant={onSuivant}
          onRetour={rang > 0 ? onRetour : undefined}
        />
      )}
      {etape === 'profil' && !confirmeeParGoogle && (
        <BoutonGoogle contexte="signup" separateur="avant" onConnecte={onConnecte} onInscription={surGoogle} />
      )}
    </div>
  )
}

/** Pré-remplit l'adresse vérifiée par Google, et le nom s'il n'a pas déjà été saisi. */
function avecGoogle(saisie: Saisie, google: InscriptionGoogle | null): Saisie {
  if (!google) return saisie
  return { ...saisie, email: google.email, nom: saisie.nom || google.nom }
}

function EtapeCourante({ etape, ...props }: PropsEtape & { etape: Exclude<NomEtape, 'verification'> }) {
  const Etape = ETAPES_SIMPLES[etape]
  return <Etape {...props} />
}
