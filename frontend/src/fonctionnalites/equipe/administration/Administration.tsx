/**
 * L'accueil de l'administration : une entrée par rubrique, avec ce qui demande l'attention
 * (une tâche planifiée en retard) directement sur la ligne.
 */
import {
  ClockCounterClockwise,
  Envelope,
  Eye,
  Heartbeat,
  ListChecks,
  Sliders,
  UserGear,
  Wallet,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'

import { requeteTaches } from '@/api/administration'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { Pastille } from '@/composants/ui/pastille'

export function Administration() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <EnTetePage titre="Administration" sousTitre="Les comptes, les règles de la plateforme et sa surveillance." />
      <ListeGroupee titre="Comptes">
        <LigneListe
          icone={UserGear}
          teinte="indigo"
          titre="Utilisateurs et équipe"
          sousTitre="Ajouter un opérateur, désactiver un compte"
          lien={{ to: '/equipe/administration/utilisateurs' }}
        />
      </ListeGroupee>
      <ListeGroupee titre="Argent et traçabilité">
        <LigneListe
          icone={Wallet}
          teinte="vert"
          titre="Transactions"
          sousTitre="Reçu, versé, graphiques par semaine et par jour"
          lien={{ to: '/equipe/administration/transactions' }}
        />
        <LigneListe
          icone={ListChecks}
          teinte="indigo"
          titre="Journal des actions"
          sousTitre="Qui a fait quoi, et quand"
          lien={{ to: '/equipe/administration/journal' }}
        />
      </ListeGroupee>
      <ListeGroupee titre="Règles">
        <LigneListe
          icone={Sliders}
          teinte="orange"
          titre="Paramètres"
          sousTitre="Marges, frais, délais, objectifs"
          lien={{ to: '/equipe/administration/parametres' }}
        />
        <LigneListe
          icone={Envelope}
          teinte="rose"
          titre="Envoi des e-mails"
          sousTitre="Le compte d’où partent codes et devis"
          lien={{ to: '/equipe/courriel' }}
        />
      </ListeGroupee>
      <ListeGroupee titre="Surveillance">
        <LigneListe
          icone={Heartbeat}
          teinte="rose"
          titre="Santé technique"
          sousTitre="Vitesse du serveur, erreurs"
          lien={{ to: '/equipe/administration/sante' }}
        />
        <LigneTaches />
        <LigneListe
          icone={Eye}
          teinte="violet"
          titre="Consultations de données"
          sousTitre="Qui a ouvert un dossier ou une pièce d’identité"
          lien={{ to: '/equipe/administration/consultations' }}
        />
      </ListeGroupee>
    </div>
  )
}

function LigneTaches() {
  const { data: taches } = useQuery(requeteTaches)
  const enRetard = taches?.filter((t) => t.en_retard).length ?? 0
  return (
    <LigneListe
      icone={ClockCounterClockwise}
      teinte="cyan"
      titre="Tâches planifiées"
      sousTitre="Relances, expirations, validations automatiques"
      valeur={
        taches &&
        (enRetard > 0 ? (
          <Pastille ton="erreur">{enRetard} en retard</Pastille>
        ) : (
          <Pastille ton="succes">À l’heure</Pastille>
        ))
      }
      lien={{ to: '/equipe/administration/taches' }}
    />
  )
}
