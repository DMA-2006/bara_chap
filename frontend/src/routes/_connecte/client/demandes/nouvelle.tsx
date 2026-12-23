import { createFileRoute, useRouter } from '@tanstack/react-router'

import { type Metier, METIERS } from '@/api/demandes'
import { Alerte } from '@/composants/ui/alerte'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { FormulaireDemande } from '@/fonctionnalites/demandes/FormulaireDemande'

type Recherche = { categorie?: Metier; description?: string; pour?: string }

export const Route = createFileRoute('/_connecte/client/demandes/nouvelle')({
  // ?categorie=plomberie : le service choisi sur l'accueil ou le profil d'un prestataire ;
  // ?description=… : ce qui a été tapé dans « Décrivez votre besoin… » ;
  // ?pour=Koné Plomberie : le prestataire depuis lequel on arrive (affichage seulement).
  validateSearch: (search: Record<string, unknown>): Recherche => {
    const recherche: Recherche = {}
    if (typeof search.categorie === 'string' && search.categorie in METIERS) {
      recherche.categorie = search.categorie as Metier
    }
    if (typeof search.description === 'string' && search.description.trim()) {
      recherche.description = search.description.slice(0, 2000)
    }
    if (typeof search.pour === 'string' && search.pour.trim()) recherche.pour = search.pour.slice(0, 120)
    return recherche
  },
  component: PageNouvelleDemande,
})

function PageNouvelleDemande() {
  const { moi } = Route.useRouteContext()
  const router = useRouter()
  const { categorie, description, pour } = Route.useSearch()
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <GrandTitre retour={{ to: '/client', libelle: 'Accueil' }} titre="Exposer un besoin" />
      {pour && (
        <Alerte ton="info">
          Votre besoin sera proposé aux pros de ce service près de chez vous, dont <strong>{pour}</strong>.
        </Alerte>
      )}
      <FormulaireDemande
        moi={moi}
        categorieInitiale={categorie}
        descriptionInitiale={description}
        surEnvoyee={() => void router.navigate({ to: '/client' })}
      />
    </section>
  )
}
