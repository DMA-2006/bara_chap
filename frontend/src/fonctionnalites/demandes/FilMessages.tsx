/**
 * Échanges sur une demande, comme dans une messagerie : bulles de texte, photos nettes,
 * notes vocales avec leur onde, documents PDF. Les envois encore dans la file s'affichent
 * tout de suite, en attente.
 */
import { ChatCircle, Check, Clock, FilePdf, Microphone } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { type Message, requeteMessages } from '@/api/demandes'
import { Rubrique } from '@/composants/ui/carte'
import { EtatVide } from '@/composants/ui/etat'
import { Composeur } from '@/fonctionnalites/messagerie/Composeur'
import { PieceMessage } from '@/fonctionnalites/messagerie/PieceMessage'
import '@/fonctionnalites/messagerie/messagerie.css'
import { useAdresseLocale } from '@/lib/apercu'
import { abandonnerEnvoi, type Envoi } from '@/lib/file-envoi'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'

// Un membre de l'équipe signe « BARA'CHAP » : le client ne parle pas à une personne nommée.
const EMETTEURS: Readonly<Record<string, string>> = {
  barachap: "BARA'CHAP",
  client: 'Client',
  reparateur: 'Réparateur',
}

/** Un message reçu depuis peu (moins de 20 s avant l'ouverture du fil) arrive en glissant. */
const RECENT_MS = 20_000

function Bulle({ message, nouveau }: { message: Message; nouveau: boolean }) {
  const photoSeule = message.piece_jointe?.type === 'photo' && !message.contenu
  return (
    <li
      className={cn(
        'flex flex-col gap-1',
        message.de_moi ? 'items-end' : 'items-start',
        nouveau && (message.de_moi ? 'bulle-arrivee-moi' : 'bulle-arrivee'),
      )}
    >
      <div
        className={cn(
          'max-w-[85%] space-y-2 rounded-3xl text-[15px] leading-relaxed sm:max-w-[75%]',
          photoSeule ? 'p-1' : 'px-4 py-2.5',
          message.de_moi
            ? 'rounded-br-md bg-primary text-primary-foreground shadow-rouge'
            : 'rounded-bl-md bg-card shadow-carte',
        )}
      >
        {message.contenu && <p className="wrap-break-word whitespace-pre-wrap">{message.contenu}</p>}
        {message.piece_jointe && <PieceMessage piece={message.piece_jointe} deMoi={message.de_moi} />}
      </div>
      <span className="flex items-center gap-1 px-2 text-[11px] text-muted-foreground">
        {message.de_moi ? 'Vous' : (EMETTEURS[message.emetteur] ?? message.emetteur)} ·{' '}
        {formaterDateHeure(message.cree_le)}
        {message.de_moi && <Check className="size-3" weight="bold" aria-label="Envoyé" />}
      </span>
    </li>
  )
}

/** Ce que l'on montre d'un envoi pas encore reçu par le serveur. */
function ContenuEnAttente({ envoi }: { envoi: Envoi }) {
  const corps = envoi.corps
  const fichier = corps.type === 'formulaire' ? corps.fichier : null
  const [blob] = useState(() =>
    fichier?.type_mime.startsWith('image/') ? new Blob([fichier.octets], { type: fichier.type_mime }) : undefined,
  )
  const adresse = useAdresseLocale(blob)

  if (corps.type === 'json')
    return <p className="wrap-break-word whitespace-pre-wrap">{String(corps.donnees.contenu ?? '')}</p>
  if (adresse)
    return (
      <img
        src={adresse}
        alt="Photo en cours d’envoi"
        className="max-h-80 w-[min(256px,62vw)] rounded-2xl object-cover"
      />
    )
  const vocal = fichier?.type_mime.startsWith('audio/')
  const Icone = vocal ? Microphone : FilePdf
  return (
    <span className="flex items-center gap-2.5">
      <Icone className="size-5 shrink-0" weight="fill" aria-hidden />
      <span className="truncate font-semibold">{vocal ? 'Note vocale' : (fichier?.nom ?? envoi.libelle)}</span>
    </span>
  )
}

function BulleEnAttente({ envoi }: { envoi: Envoi }) {
  const refuse = envoi.etat === 'refuse'
  const photo = envoi.corps.type === 'formulaire' && envoi.corps.fichier.type_mime.startsWith('image/')
  return (
    <li className="bulle-arrivee-moi flex flex-col items-end gap-1">
      <div
        className={cn(
          'max-w-[85%] rounded-3xl rounded-br-md bg-primary/60 text-[15px] leading-relaxed text-primary-foreground sm:max-w-[75%]',
          photo ? 'p-1' : 'px-4 py-2.5',
        )}
      >
        <ContenuEnAttente envoi={envoi} />
      </div>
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
  const [ouvertLe] = useState(() => Date.now())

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
          <Bulle
            key={message.id}
            message={message}
            // Mes messages remplacent leur bulle en attente : pas de seconde arrivée.
            nouveau={!message.de_moi && Date.parse(message.cree_le) > ouvertLe - RECENT_MS}
          />
        ))}
        {envois.map((envoi) => (
          <BulleEnAttente key={envoi.cle_envoi} envoi={envoi} />
        ))}
      </ul>
      <Composeur demandeId={demandeId} />
    </Rubrique>
  )
}
