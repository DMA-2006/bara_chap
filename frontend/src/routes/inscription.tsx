import { createFileRoute, Link } from '@tanstack/react-router'

import { useApresConnexion, versEspaceSiConnecte } from '@/fonctionnalites/connexion/acces'
import { CadreAcces } from '@/fonctionnalites/connexion/CadreAcces'
import { FormulaireInscription } from '@/fonctionnalites/connexion/FormulaireInscription'

type Recherche = { profil?: 'prestataire' }

/** `?profil=prestataire` (ou `?veut=prestataire`, ou l'ancien `?profil=reparateur`) pré-coche « Proposer mes services ». */
function lireRecherche(recherche: Record<string, unknown>): Recherche {
  const { profil, veut } = recherche
  return profil === 'prestataire' || profil === 'reparateur' || veut === 'prestataire' ? { profil: 'prestataire' } : {}
}

export const Route = createFileRoute('/inscription')({
  validateSearch: lireRecherche,
  beforeLoad: ({ context }) => versEspaceSiConnecte(context.clientRequetes),
  component: PageInscription,
})

function PageInscription() {
  const apresConnexion = useApresConnexion()
  const { profil } = Route.useSearch()

  return (
    <CadreAcces
      titre="Créer un compte"
      sousTitre="Quelques étapes, une question à la fois."
      compact
      large
      pied={
        <>
          Déjà un compte ?{' '}
          <Link
            to="/connexion"
            className="font-semibold text-primary-fonce underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary"
          >
            Se connecter
          </Link>
        </>
      }
    >
      <FormulaireInscription prestataire={profil === 'prestataire'} onConnecte={apresConnexion} />
    </CadreAcces>
  )
}
