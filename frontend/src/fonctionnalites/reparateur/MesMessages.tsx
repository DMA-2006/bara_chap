import { useQuery } from '@tanstack/react-query'
import { ChatCenteredText } from '@phosphor-icons/react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { requeteFils } from '@/api/reparateur'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { FilMessages } from '@/fonctionnalites/demandes/FilMessages'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { useEnvois } from '@/lib/reseau'

/** Les fils ouverts par BARA'CHAP avec ce réparateur, un par demande. */
export function MesMessages() {
  const { data: fils, isPending, error } = useQuery(requeteFils)
  return (
    <div className="space-y-6">
      <EnTetePage
        titre="Messages"
        sousTitre="Vos échanges avec BARA’CHAP, un fil par chantier."
        retour={{ to: '/reparateur', libelle: 'Accueil' }}
      />
      {isPending && <Chargement lignes={3} />}
      {!fils && error && <Alerte>{messageErreur(error)}</Alerte>}
      {fils?.length === 0 && (
        <EtatVide
          icone={ChatCenteredText}
          illustration="speech-balloon"
          titre="Aucun message de BARA’CHAP."
          texte="Quand BARA’CHAP vous écrit à propos d’un chantier, le fil apparaît ici."
        />
      )}
      {fils && fils.length > 0 && (
        <ListeGroupee>
          {fils.map((fil) => (
            <LigneListe
              key={fil.demande_id}
              visuel={<TuileMetier metier={fil.categorie} taille="sm" />}
              titre={`${METIERS[fil.categorie]} · ${libelleCommune(fil.commune)}`}
              sousTitre={fil.reference}
              lien={{ to: '/reparateur/messages/$demandeId', params: { demandeId: fil.demande_id } }}
            />
          ))}
        </ListeGroupee>
      )}
    </div>
  )
}

export function FilReparateur({ demandeId }: { demandeId: string }) {
  const envois = useEnvois().filter((e) => e.nature === 'message' && e.demande_id === demandeId)
  const { data: fils } = useQuery(requeteFils)
  const fil = fils?.find((f) => f.demande_id === demandeId)
  return (
    <div className="space-y-6">
      <EnTetePage
        titre={fil ? `${METIERS[fil.categorie]} · ${libelleCommune(fil.commune)}` : 'Conversation'}
        sousTitre={fil?.reference}
        retour={{ to: '/reparateur/messages', libelle: 'Messages' }}
      />
      <FilMessages demandeId={demandeId} envois={envois} titre="Messages avec BARA’CHAP" />
    </div>
  )
}
