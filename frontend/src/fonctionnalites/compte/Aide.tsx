/** Aide : les questions qu'on nous pose le plus, en quelques lignes. */
import {
  ArrowsLeftRight,
  CaretDown,
  ChatCircleDots,
  type Icon,
  Key,
  LockKey,
  Megaphone,
  SealCheck,
  Wrench,
} from '@phosphor-icons/react'

import type { Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { EnTetePage } from '@/composants/ui/en-tete-page'

const QUESTIONS: readonly { question: string; reponse: string; icone: Icon; teinte: Teinte }[] = [
  {
    question: 'Comment exposer un besoin ?',
    reponse:
      'Touchez « Exposer », choisissez le service, décrivez ce qu’il faut faire, ajoutez des photos si vous pouvez. BARA’CHAP le propose aux prestataires de votre zone et vous envoie un devis.',
    icone: Megaphone,
    teinte: 'marque',
  },
  {
    question: 'À quoi sert le code secret ?',
    reponse:
      'Ce sont 4 chiffres que vous seul connaissez. Ils confirment les actions importantes : accepter un devis, changer votre numéro Mobile Money. Après 5 erreurs, ces actions sont bloquées 15 minutes.',
    icone: LockKey,
    teinte: 'jaune',
  },
  {
    question: 'J’ai oublié mon code secret',
    reponse: 'Dans Mon compte → Code secret, choisissez-en un nouveau : votre mot de passe suffit.',
    icone: Key,
    teinte: 'orange',
  },
  {
    question: 'Comment proposer mes services ?',
    reponse:
      'Dans Mon compte, touchez « Devenir prestataire », choisissez vos services et vos zones, puis complétez votre dossier. Une fois validé par BARA’CHAP, vous apparaissez dans l’annuaire et recevez des demandes.',
    icone: Wrench,
    teinte: 'indigo',
  },
  {
    question: 'Passer du mode client au mode prestataire',
    reponse:
      'Si votre compte a les deux, la bascule « Client / Prestataire » est en haut de l’écran (ou dans le menu sur ordinateur).',
    icone: ArrowsLeftRight,
    teinte: 'violet',
  },
  {
    question: 'À quoi servent les badges de confiance ?',
    reponse:
      'Ils rassurent ceux avec qui vous travaillez : e-mail confirmé, photo, téléphone, référence, dossier validé. Mon compte vous dit ce qu’il reste à faire pour chacun.',
    icone: SealCheck,
    teinte: 'vert',
  },
  {
    question: 'Nous contacter',
    reponse:
      'Pour une demande en cours, écrivez-nous dans son fil de messages : l’équipe vous répond au plus vite, avec tout le contexte sous les yeux.',
    icone: ChatCircleDots,
    teinte: 'cyan',
  },
]

export function Aide() {
  return (
    <div className="max-w-2xl space-y-6">
      <EnTetePage
        titre="Aide"
        sousTitre="Les réponses aux questions fréquentes."
        retour={{ to: '/compte', libelle: 'Mon compte' }}
      />
      <ul className="divide-y divide-border/80 overflow-hidden rounded-2xl bg-card shadow-carte">
        {QUESTIONS.map(({ question, reponse, icone, teinte }) => (
          <li key={question}>
            <details className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3.5 px-4 py-3 text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <TuileIcone icone={icone} teinte={teinte} />
                <span className="flex-1">{question}</span>
                <CaretDown
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <p className="pr-5 pb-5 pl-[62px] text-[15px] leading-relaxed text-muted-foreground">{reponse}</p>
            </details>
          </li>
        ))}
      </ul>
    </div>
  )
}
