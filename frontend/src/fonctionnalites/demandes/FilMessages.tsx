/** Échanges entre le client et BARA'CHAP sur une demande. */
import { useQuery } from '@tanstack/react-query'
import { ChatCircle, Clock, PaperPlaneTilt } from '@phosphor-icons/react'
import { useState } from 'react'

import { envoyerMessage, type Message, requeteMessages } from '@/api/demandes'
import { Bouton } from '@/composants/ui/bouton'
import { Rubrique } from '@/composants/ui/carte'
import { EtatVide } from '@/composants/ui/etat'
import { abandonnerEnvoi, type Envoi } from '@/lib/file-envoi'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'

import { VignettePiece } from './VignettePiece'

// Un membre de l'équipe signe « BARA'CHAP » : le client ne parle pas à une personne nommée.
const EMETTEURS: Readonly<Record<string, string>> = {
  barachap: "BARA'CHAP",
  client: 'Client',
  reparateur: 'Réparateur',
}

function Bulle({ message }: { message: Message }) {
  return (
    <li className={cn('flex flex-col gap-1', message.de_moi ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'max-w-[85%] space-y-2 rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-[75%]',
          message.de_moi
            ? 'rounded-br-md bg-primary text-primary-foreground shadow-rouge'
            : 'rounded-bl-md bg-card shadow-carte',
        )}
      >
        {message.contenu && <p className="whitespace-pre-wrap break-words">{message.contenu}</p>}
        {message.piece_jointe && (
          <div className="w-48 max-w-full">
            <VignettePiece piece={message.piece_jointe} />
          </div>
        )}
      </div>
      <span className="px-2 text-[11px] text-muted-foreground">
        {message.de_moi ? 'Vous' : (EMETTEURS[message.emetteur] ?? message.emetteur)} ·{' '}
        {formaterDateHeure(message.cree_le)}
      </span>
    </li>
  )
}

function BulleEnAttente({ envoi }: { envoi: Envoi }) {
  const contenu = envoi.corps.type === 'json' ? String(envoi.corps.donnees.contenu ?? '') : ''
  const refuse = envoi.etat === 'refuse'
  return (
    <li className="flex flex-col items-end gap-1">
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-md bg-primary/60 px-4 py-2.5 text-[15px] leading-relaxed text-primary-foreground sm:max-w-[75%]">
        {contenu}
      </p>
      <span
        className={cn(
          'flex items-center gap-1 px-2 text-[11px]',
          refuse ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {refuse ? (
          <>
            Non envoyé : {envoi.erreur?.message}
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => void abandonnerEnvoi(envoi.cle_envoi)}
            >
              Retirer
            </button>
          </>
        ) : (
          <>
            <Clock className="size-3" aria-hidden /> En attente d’envoi
          </>
        )}
      </span>
    </li>
  )
}

export function FilMessages({
  demandeId,
  envois,
  titre = "Messages avec BARA'CHAP",
  invitation = 'Une question, une précision ? Écrivez-nous ici.',
}: {
  demandeId: string
  envois: Envoi[]
  titre?: string
  invitation?: string
}) {
  const { data: messages = [] } = useQuery(requeteMessages(demandeId))
  const [texte, setTexte] = useState('')

  const envoyer = async () => {
    const contenu = texte.trim()
    if (!contenu) return
    setTexte('')
    await envoyerMessage(demandeId, contenu)
  }

  return (
    <Rubrique titre={titre}>
      {messages.length === 0 && envois.length === 0 && (
        <EtatVide
          icone={ChatCircle}
          illustration="speech-balloon"
          titre="Aucun message"
          texte={invitation}
          className="py-7"
        />
      )}
      <ul className="space-y-3 empty:hidden" aria-live="polite">
        {messages.map((message) => (
          <Bulle key={message.id} message={message} />
        ))}
        {envois.map((envoi) => (
          <BulleEnAttente key={envoi.cle_envoi} envoi={envoi} />
        ))}
      </ul>
      <form
        className="flex items-end gap-2 rounded-[1.75rem] bg-card p-2 shadow-carte focus-within:ring-2 focus-within:ring-primary/20"
        onSubmit={(e) => {
          e.preventDefault()
          void envoyer()
        }}
      >
        <label className="sr-only" htmlFor="nouveau-message">
          Votre message
        </label>
        <textarea
          id="nouveau-message"
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          maxLength={2000}
          rows={1}
          placeholder="Votre message…"
          className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-base placeholder:text-muted-foreground/70 focus-visible:outline-none"
        />
        <Bouton
          type="submit"
          taille="icone"
          aria-label="Envoyer le message"
          disabled={!texte.trim()}
          className="size-11 shrink-0"
        >
          <PaperPlaneTilt className="size-[18px]" aria-hidden />
        </Bouton>
      </form>
    </Rubrique>
  )
}
