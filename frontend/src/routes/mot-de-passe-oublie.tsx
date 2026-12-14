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
      sousTitre="Un code par e-mail, et c’est réglé."
      pied={
        <Link
          to="/connexion"
          className="font-semibold text-primary-fonce underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary"
        >
          Retour à la connexion
        </Link>
      }
    >
      <FormulaireMotDePasseOublie onConnecte={apresConnexion} />
    </CadreAcces>
  )
}
