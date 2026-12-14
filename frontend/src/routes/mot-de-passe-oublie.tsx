import { createFileRoute, Link } from '@tanstack/react-router'

import { useApresConnexion, versEspaceSiConnecte } from '@/fonctionnalites/connexion/acces'
import { CadreAcces } from '@/fonctionnalites/connexion/CadreAcces'
import { FormulaireMotDePasseOublie } from '@/fonctionnalites/connexion/FormulaireMotDePasseOublie'

export const Route = createFileRoute('/mot-de-passe-oublie')({
  beforeLoad: ({ context }) => versEspaceSiConnecte(context.clientRequetes),
  component: PageMotDePasseOublie,
})

function PageMotDePasseOublie() {
  const apresConnexion = useApresConnexion()
  return (
    <CadreAcces
      titre="Mot de passe oublié"
      sousTitre="Choisissez-en un nouveau en quelques secondes."
      pied={
        <Link to="/connexion" className="font-semibold text-primary hover:underline">
          Retour à la connexion
        </Link>
      }
    >
      <FormulaireMotDePasseOublie onConnecte={apresConnexion} />
    </CadreAcces>
  )
}
