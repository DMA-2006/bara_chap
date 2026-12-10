import { createFileRoute, Link } from '@tanstack/react-router'

import { useApresConnexion, versEspaceSiConnecte } from '@/fonctionnalites/connexion/acces'
import { CadreAcces } from '@/fonctionnalites/connexion/CadreAcces'
import { FormulaireConnexion } from '@/fonctionnalites/connexion/FormulaireConnexion'

export const Route = createFileRoute('/connexion')({
  beforeLoad: ({ context }) => versEspaceSiConnecte(context.clientRequetes),
  component: PageConnexion,
})

const lien = 'font-semibold text-primary hover:underline'

function PageConnexion() {
  const apresConnexion = useApresConnexion()
  return (
    <CadreAcces
      titre="Se connecter"
      sousTitre="Heureux de vous revoir."
      pied={
        <>
          Pas encore de compte ?{' '}
          <Link to="/inscription" className={lien}>
            Créer un compte
          </Link>
        </>
      }
    >
      <FormulaireConnexion
        onConnecte={apresConnexion}
        lienMotDePasseOublie={
          <Link to="/mot-de-passe-oublie" className={lien}>
            Mot de passe oublié ?
          </Link>
        }
      />
    </CadreAcces>
  )
}
