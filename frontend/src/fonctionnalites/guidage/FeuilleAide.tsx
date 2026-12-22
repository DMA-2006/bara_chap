/**
 * FeuilleAide — la feuille ouverte par le bouton « Aide » de la coque, partout : 4 à 5 réponses
 * simples (adaptées au mode), un contact (Appeler / WhatsApp si `VITE_CONTACT_TELEPHONE` est
 * réglé, et l'e-mail direction@barachap.com), la page d'aide complète et « Revoir la présentation ».
 *
 * Props : `ouverte`, `surFermeture`, `mode: 'client' | 'prestataire' | 'equipe'`,
 * `surRevoir?: () => void` (rouvre l'écran de bienvenue ; absent pour l'équipe).
 */
import {
  BookOpen,
  CaretDown,
  ChatCircleText,
  EnvelopeSimple,
  Phone,
  PlayCircle,
  Question,
  WhatsappLogo,
} from '@phosphor-icons/react'

import { TuileIcone } from '@/composants/TuileIcone'
import type { Teinte } from '@/composants/teintes'
import { Feuille } from '@/composants/ui/feuille'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'

import { COURRIEL_CONTACT, QUESTIONS_AIDE, telephoneAssistance } from './contenu'

const TEINTES_QUESTIONS: readonly Teinte[] = ['bleu', 'vert', 'orange', 'violet', 'menthe']

export function FeuilleAide({
  ouverte,
  surFermeture,
  mode,
  surRevoir,
}: {
  ouverte: boolean
  surFermeture: () => void
  mode: 'client' | 'prestataire' | 'equipe'
  surRevoir?: () => void
}) {
  const telephone = telephoneAssistance()
  return (
    <Feuille ouverte={ouverte} surFermeture={surFermeture} titre="Besoin d’aide ?" description="Les réponses rapides.">
      <div className="space-y-6">
        <ul className="overflow-hidden rounded-2xl bg-card shadow-carte ring-1 ring-border/60 [&>li+li_.separateur]:border-t">
          {QUESTIONS_AIDE[mode].map(({ question, reponse }, i) => (
            <li key={question}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3.5 pl-4 focus-visible:bg-muted focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                  <TuileIcone icone={Question} teinte={TEINTES_QUESTIONS[i % TEINTES_QUESTIONS.length]} />
                  <span className="separateur flex min-h-14 flex-1 items-center gap-3 border-border/80 py-2.5 pr-4">
                    <span className="flex-1 text-[15px] leading-snug font-semibold">{question}</span>
                    <CaretDown
                      className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                      weight="bold"
                      aria-hidden
                    />
                  </span>
                </summary>
                <p className="animate-apparition pr-4 pb-4 pl-[3.75rem] text-[15px] leading-relaxed text-muted-foreground">
                  {reponse}
                </p>
              </details>
            </li>
          ))}
        </ul>

        <ListeGroupee titre="Nous joindre">
          {telephone && <LigneListe icone={Phone} teinte="vert" titre="Appeler BARA’CHAP" href={`tel:${telephone}`} />}
          {telephone && (
            <LigneListe
              icone={WhatsappLogo}
              teinte="vert"
              titre="Écrire sur WhatsApp"
              href={`https://wa.me/${telephone.replace(/^\+/, '')}`}
            />
          )}
          {mode === 'client' && (
            <LigneListe
              icone={ChatCircleText}
              teinte="bleu"
              titre="Écrire à l’équipe"
              sousTitre="Dans le fil de votre demande"
              lien={{ to: '/client/demandes' }}
            />
          )}
          {mode === 'prestataire' && (
            <LigneListe
              icone={ChatCircleText}
              teinte="bleu"
              titre="Écrire à l’équipe"
              sousTitre="Vos messages avec BARA’CHAP"
              lien={{ to: '/reparateur/messages' }}
            />
          )}
          <LigneListe
            icone={EnvelopeSimple}
            teinte="indigo"
            titre="Écrire par e-mail"
            sousTitre={COURRIEL_CONTACT}
            href={`mailto:${COURRIEL_CONTACT}`}
          />
          <LigneListe icone={BookOpen} teinte="orange" titre="Toutes les réponses" lien={{ to: '/compte/aide' }} />
          {surRevoir && (
            <LigneListe icone={PlayCircle} teinte="marque" titre="Revoir la présentation" onClick={surRevoir} />
          )}
        </ListeGroupee>
      </div>
    </Feuille>
  )
}
