/** Échanges entre le client et BARA'CHAP sur une demande. */
import { useQuery } from '@tanstack/react-query'
import { Clock, Send } from 'lucide-react'
import { useState } from 'react'

import { envoyerMessage, type Message, requeteMessages } from '@/api/demandes'
import { Bouton } from '@/composants/ui/bouton'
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
          'max-w-[85%] space-y-2 rounded-lg px-3 py-2 text-sm',
          message.de_moi ? 'bg-primary text-primary-foreground' : 'bg-muted',
        )}
      >
        {message.contenu && <p className="whitespace-pre-wrap break-words">{message.contenu}</p>}
        {message.piece_jointe && (
          <div className="w-48">
            <VignettePiece piece={message.piece_jointe} />
          </div>
        )}
      </div>
      <span className="text-xs text-muted-foreground">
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
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg bg-primary/60 px-3 py-2 text-sm text-primary-foreground">
        {contenu}
      </p>
      <span className={cn('flex items-center gap-1 text-xs', refuse ? 'text-destructive' : 'text-muted-foreground')}>
        {refuse ? (
          <>
            Non envoyé : {envoi.erreur?.message}
            <button type="button" className="underline" onClick={() => void abandonnerEnvoi(envoi.cle_envoi)}>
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
    <section className="space-y-3">
      <h2 className="font-semibold">{titre}</h2>
      {messages.length === 0 && envois.length === 0 && <p className="text-sm text-muted-foreground">{invitation}</p>}
      <ul className="space-y-3" aria-live="polite">
        {messages.map((message) => (
          <Bulle key={message.id} message={message} />
        ))}
        {envois.map((envoi) => (
          <BulleEnAttente key={envoi.cle_envoi} envoi={envoi} />
        ))}
      </ul>
      <form
        className="flex items-end gap-2"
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
          rows={2}
          placeholder="Votre message…"
          className="min-h-11 flex-1 rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Bouton type="submit" aria-label="Envoyer le message" disabled={!texte.trim()}>
          <Send className="size-4" aria-hidden />
        </Bouton>
      </form>
    </section>
  )
}
