/**
 * L'écran d'une facture (client et équipe) : la feuille, et deux gestes — « Télécharger en PDF »
 * (l'impression du navigateur, en A4, sans la coque) et « Envoyer » (partage du téléphone,
 * WhatsApp ou lien copié). Sur ordinateur, les gestes et le reste à payer sont à droite.
 */
import { useQuery } from '@tanstack/react-query'
import { Copy, DownloadSimple, PaperPlaneTilt, Receipt, ShareNetwork, WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'

import { messageErreur } from '@/api/erreurs'
import {
  type Facture,
  lienFacture,
  lienWhatsApp,
  partagerFacture,
  requeteFacture,
  STATUTS_FACTURE,
} from '@/api/factures'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { Feuille } from '@/composants/ui/feuille'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { Pastille } from '@/composants/ui/pastille'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { Montant } from '@/fonctionnalites/finances/elements'
import { cn } from '@/lib/utils'

import { ApercuFacture, ImpressionFacture } from './ApercuFacture'
import { formaterDateLongue, nomFichier } from './facture'

type Espace = 'client' | 'equipe'

/** Imprime (ou enregistre en PDF) : le titre du document devient le nom du fichier proposé. */
function imprimer(facture: Facture) {
  const titre = document.title
  document.title = nomFichier(facture)
  window.addEventListener('afterprint', () => (document.title = titre), { once: true })
  window.print()
}

function FeuilleEnvoi({
  facture,
  ouverte,
  surFermeture,
}: {
  facture: Facture
  ouverte: boolean
  surFermeture: () => void
}) {
  const lien = lienFacture(facture.demande_id)
  const [issue, setIssue] = useState<string | null>(null)
  const partageNatif = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function partager() {
    const resultat = await partagerFacture(facture, lien)
    if (resultat === 'partage') surFermeture()
    else if (resultat === 'copie') setIssue('Lien copié. Collez-le dans un message.')
    else if (resultat === 'impossible') setIssue('Copie impossible : sélectionnez le lien ci-dessous.')
  }

  async function copier() {
    try {
      await navigator.clipboard.writeText(lien)
      setIssue('Lien copié. Collez-le dans un message.')
    } catch {
      setIssue('Copie impossible : sélectionnez le lien ci-dessous.')
    }
  }

  return (
    <Feuille
      ouverte={ouverte}
      surFermeture={() => {
        setIssue(null)
        surFermeture()
      }}
      titre="Envoyer la facture"
      description={`${facture.numero} · ${facture.client_nom}`}
    >
      <div className="space-y-3">
        {partageNatif && (
          <Bouton taille="grande" className="w-full" onClick={() => void partager()}>
            <ShareNetwork className="size-5" weight="bold" aria-hidden />
            Partager…
          </Bouton>
        )}
        <a
          href={lienWhatsApp(facture, lien)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(variantesBouton({ variante: 'contour', taille: 'grande' }), 'w-full text-[#128C4A]')}
        >
          <WhatsappLogo className="size-5" weight="fill" aria-hidden />
          WhatsApp
        </a>
        <Bouton taille="grande" variante="contour" className="w-full" onClick={() => void copier()}>
          <Copy className="size-5" weight="bold" aria-hidden />
          Copier le lien
        </Bouton>
        {issue && <Alerte ton="succes">{issue}</Alerte>}
        <p className="truncate rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground select-all">{lien}</p>
      </div>
    </Feuille>
  )
}

function Gestes({ facture, surEnvoi, className }: { facture: Facture; surEnvoi: () => void; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-2', className)}>
      <Bouton variante="contour" onClick={() => imprimer(facture)}>
        <DownloadSimple className="size-5" weight="bold" aria-hidden />
        PDF
      </Bouton>
      <Bouton onClick={surEnvoi}>
        <PaperPlaneTilt className="size-5" weight="fill" aria-hidden />
        Envoyer
      </Bouton>
    </div>
  )
}

/** À droite sur ordinateur : le reste à payer et les gestes. */
function Resume({ facture, surEnvoi }: { facture: Facture; surEnvoi: () => void }) {
  const { libelle, ton } = STATUTS_FACTURE[facture.statut]
  const payee = facture.statut === 'payee'
  return (
    <Carte className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-muted-foreground">{payee ? 'Réglée' : 'Reste à payer'}</p>
        <Pastille ton={ton}>{libelle}</Pastille>
      </div>
      <Montant valeur={payee ? facture.montant : facture.reste_a_payer} className="block text-[40px] leading-none" />
      <p className="text-sm text-muted-foreground">
        {payee && facture.payee_le
          ? `Payée le ${formaterDateLongue(facture.payee_le)}`
          : `Avant le ${formaterDateLongue(facture.echeance_le)}`}
      </p>
      <div className="space-y-2">
        <Bouton className="w-full" onClick={surEnvoi}>
          <PaperPlaneTilt className="size-5" weight="fill" aria-hidden />
          Envoyer
        </Bouton>
        <Bouton variante="contour" className="w-full" onClick={() => imprimer(facture)}>
          <DownloadSimple className="size-5" weight="bold" aria-hidden />
          Télécharger en PDF
        </Bouton>
      </div>
    </Carte>
  )
}

export function PageFacture({ demandeId, espace }: { demandeId: string; espace: Espace }) {
  const { data: facture, isPending, error } = useQuery(requeteFacture(demandeId))
  const [envoi, setEnvoi] = useState(false)
  const retour =
    espace === 'client'
      ? ({ to: '/client/demandes/$demandeId', params: { demandeId }, libelle: 'La demande' } as const)
      : ({ to: '/equipe/demandes/$demandeId', params: { demandeId }, libelle: 'Le dossier' } as const)

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <GrandTitre titre="Facture" retour={retour} />
      {isPending && <Chargement forme="fiche" />}
      {error && <Alerte>{messageErreur(error)}</Alerte>}
      {facture === null && (
        <EtatVide icone={Receipt} titre="Pas encore de facture." texte="Elle arrive après la validation des travaux." />
      )}
      {facture && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <Gestes facture={facture} surEnvoi={() => setEnvoi(true)} className="lg:hidden" />
            <ApercuFacture facture={facture} className="animate-apparition lg:col-span-8" />
            <aside className="hidden lg:sticky lg:top-6 lg:col-span-4 lg:block">
              <Resume facture={facture} surEnvoi={() => setEnvoi(true)} />
            </aside>
          </div>
          <FeuilleEnvoi facture={facture} ouverte={envoi} surFermeture={() => setEnvoi(false)} />
          <ImpressionFacture facture={facture} />
        </>
      )}
    </div>
  )
}
