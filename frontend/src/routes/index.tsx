import { createFileRoute, isRedirect } from '@tanstack/react-router'

import { versEspaceSiConnecte } from '@/fonctionnalites/connexion/acces'
import { Accueil } from '@/fonctionnalites/intro/Accueil'

/**
 * `/` : comme une application, un compte connecté arrive directement dans son espace ; un
 * visiteur voit l'introduction la première fois, puis le site. Une session périmée (le compte
 * ne se lit plus) n'empêche pas de voir l'accueil.
 */
export const Route = createFileRoute('/')({
  beforeLoad: async ({ context }) => {
    try {
      await versEspaceSiConnecte(context.clientRequetes)
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur
    }
  },
  component: Accueil,
})
