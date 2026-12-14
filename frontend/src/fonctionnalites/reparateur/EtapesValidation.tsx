/**
 * Tant que le prestataire n'est pas validé : où en est son dossier, ce qui manque, et ce qui
 * se passe ensuite. Affiché en tête du tableau de bord.
 */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Check, WarningCircle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import { requeteCandidature } from '@/api/reparateur'
import { Icone3D } from '@/composants/Icone3D'
import { Chargement } from '@/composants/ui/etat'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { cn } from '@/lib/utils'

type EtatEtape = 'fait' | 'en_cours' | 'a_venir'

function Etape({
  etat,
  numero,
  titre,
  children,
  derniere = false,
}: {
  etat: EtatEtape
  numero: number
  titre: string
  children?: ReactNode
  derniere?: boolean
}) {
  return (
    <li className="relative flex gap-3.5 pb-5 last:pb-0">
      {!derniere && (
        <span
          aria-hidden
          className={cn('absolute top-9 bottom-0 left-[15px] w-0.5', etat === 'fait' ? 'bg-succes/40' : 'bg-border')}
        />
      )}
      <span
        className={cn(
          'relative flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
          etat === 'fait' && 'bg-succes text-white',
          etat === 'en_cours' && 'bg-encre text-white',
          etat === 'a_venir' && 'bg-muted text-muted-foreground',
        )}
      >
        {etat === 'fait' ? <Check className="size-4" weight="bold" aria-label="Fait" /> : numero}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <p className={cn('font-bold', etat === 'a_venir' && 'text-muted-foreground')}>{titre}</p>
        {children && <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{children}</div>}
      </div>
    </li>
  )
}

export function EtapesValidation() {
  const { data: dossier, isPending } = useQuery(requeteCandidature)
  if (isPending) return <Chargement lignes={2} />
  if (!dossier || dossier.statut === 'valide') return null

  const envoye = dossier.statut === 'a_examiner'
  const complet = dossier.manques.length === 0
  const refuse = dossier.statut === 'refuse'
  const suspendu = dossier.statut === 'suspendu'

  return (
    <section className="space-y-5 rounded-2xl bg-card p-5 shadow-carte sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted">
          <Icone3D nom={envoye ? 'magnifying-glass-tilted-left' : 'clipboard'} className="size-6 text-foreground" />
        </span>
        <div className="min-w-0 space-y-1">
          <h2 className="text-lg leading-tight font-semibold tracking-tight">
            {suspendu
              ? 'Compte suspendu'
              : envoye
                ? 'Dossier en cours d’examen'
                : refuse
                  ? 'Dossier à corriger'
                  : 'Terminez votre inscription'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {suspendu
              ? 'Contactez BARA’CHAP pour en savoir plus.'
              : 'Une fois validé, vous recevez les besoins des clients de vos services et pouvez être choisi.'}
          </p>
        </div>
      </div>

      {refuse && dossier.motif_refus && (
        <p className="flex items-start gap-2.5 rounded-xl bg-destructive/8 px-4 py-3 text-sm text-destructive">
          <WarningCircle className="mt-0.5 size-4 shrink-0" weight="fill" aria-hidden />
          <span>
            <strong className="font-semibold">Motif : </strong>
            {dossier.motif_refus}
          </span>
        </p>
      )}

      {!suspendu && (
        <ol aria-label="Étapes de validation">
          <Etape etat="fait" numero={1} titre="Compte créé" />
          <Etape etat={envoye || complet ? 'fait' : 'en_cours'} numero={2} titre="Compléter votre dossier">
            {complet ? (
              'Photo, pièce d’identité, preuves et référence : tout est là.'
            ) : (
              <>
                Il manque :
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {dossier.manques.map((manque) => (
                    <li
                      key={manque}
                      className="rounded-full bg-attention/18 px-2.5 py-1 text-xs font-medium text-attention-fonce"
                    >
                      {manque}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Etape>
          <Etape etat={envoye ? 'en_cours' : complet ? 'en_cours' : 'a_venir'} numero={3} titre="Examen par BARA’CHAP">
            {envoye
              ? 'L’équipe vérifie vos pièces et appelle votre référence. Vous serez prévenu par e-mail.'
              : 'Envoyez le dossier : l’équipe vérifie vos pièces et appelle votre référence.'}
          </Etape>
          <Etape etat="a_venir" numero={4} titre="Vous recevez des opportunités" derniere>
            Votre profil apparaît dans l’annuaire et les besoins de vos services arrivent ici.
          </Etape>
        </ol>
      )}

      {!envoye && !suspendu && (
        <Link to="/reparateur/inscription" className={cn(variantesBouton({ taille: 'grande' }), 'w-full')}>
          {complet ? 'Envoyer mon dossier' : 'Compléter mon dossier'} <ArrowRight className="size-5" aria-hidden />
        </Link>
      )}
    </section>
  )
}
