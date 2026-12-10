import { createFileRoute, Link } from '@tanstack/react-router'

import { useApresConnexion, versEspaceSiConnecte } from '@/fonctionnalites/connexion/acces'
import { CadreAcces } from '@/fonctionnalites/connexion/CadreAcces'
import { FormulaireInscription, type Profil } from '@/fonctionnalites/connexion/FormulaireInscription'

export const Route = createFileRoute('/inscription')({
  validateSearch: (search: Record<string, unknown>): { profil?: Profil } =>
    search.profil === 'reparateur' ? { profil: 'reparateur' } : {},
  beforeLoad: ({ context }) => versEspaceSiConnecte(context.clientRequetes),
  component: PageInscription,
})

function PageInscription() {
  const apresConnexion = useApresConnexion()
  const { profil = 'client' } = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <CadreAcces
      titre="Créer un compte"
      sousTitre={
        profil === 'reparateur'
          ? 'Rejoignez le réseau de réparateurs BARA’CHAP.'
          : 'Signalez vos pannes et suivez chaque intervention.'
      }
      pied={
        <>
          Déjà un compte ?{' '}
          <Link to="/connexion" className="font-semibold text-primary hover:underline">
            Se connecter
          </Link>
        </>
      }
    >
      <FormulaireInscription
        profil={profil}
        onProfil={(choix) => void navigate({ search: choix === 'reparateur' ? { profil: choix } : {}, replace: true })}
        onConnecte={apresConnexion}
      />
    </CadreAcces>
  )
}
