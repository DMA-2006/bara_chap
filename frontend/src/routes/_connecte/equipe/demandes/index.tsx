import { createFileRoute } from '@tanstack/react-router'

import { METIERS, STATUTS, URGENCES } from '@/api/demandes'
import { FILES_DE_TRAVAIL } from '@/api/equipe'
import { FileDeTravail, type RechercheFile } from '@/fonctionnalites/equipe/FileDeTravail'
import { ecrireListe, lireListe, lireTexte } from '@/fonctionnalites/equipe/filtres'
import { COMMUNES } from '@/lib/validation'

/** Étape, recherche et filtres dans l'adresse : un lien partagé ou un retour arrière les garde. */
export const Route = createFileRoute('/_connecte/equipe/demandes/')({
  validateSearch: (search: Record<string, unknown>): RechercheFile => {
    const file = FILES_DE_TRAVAIL.find((f) => f.cle === search.file)?.cle
    return {
      ...(file ? { file } : {}),
      ...nonVide('q', lireTexte(search.q)),
      ...nonVide('metier', ecrireListe(lireListe(search.metier, METIERS))),
      ...nonVide('commune', ecrireListe(lireListe(search.commune, COMMUNES))),
      ...nonVide('urgence', ecrireListe(lireListe(search.urgence, URGENCES))),
      ...nonVide('statut', ecrireListe(lireListe(search.statut, STATUTS))),
    }
  },
  component: PageFile,
})

function nonVide<K extends string>(cle: K, valeur: string | undefined): Partial<Record<K, string>> {
  return valeur === undefined ? {} : ({ [cle]: valeur } as Record<K, string>)
}

function PageFile() {
  return <FileDeTravail recherche={Route.useSearch()} />
}
