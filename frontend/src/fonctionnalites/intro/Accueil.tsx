/**
 * La porte d'entrée de `/` pour un visiteur, comme une application : la première fois,
 * l'introduction (une seule fois), puis l'écran de départ. À chaque visite suivante, même
 * après un rechargement : directement l'écran de départ. « Voir sans compte » ouvre le site.
 * Un compte connecté ne passe pas par ici : il va dans son espace (voir routes/index.tsx).
 *
 * Seuls les tests de bout en bout, qui coupent le guidage, arrivent directement sur le site.
 */
import { useState } from 'react'

import { PageAccueil } from '@/fonctionnalites/accueil/PageAccueil'
import { dejaVu, guidageDesactive, marquerVu } from '@/fonctionnalites/guidage/memoire'

import { SUJET_INTRO } from './contenu'
import { EcranDepart } from './EcranDepart'
import { Introduction } from './Introduction'

type Vue = 'introduction' | 'depart' | 'site'

function vueInitiale(): Vue {
  if (guidageDesactive()) return 'site'
  return dejaVu(SUJET_INTRO) ? 'depart' : 'introduction'
}

export function Accueil() {
  const [vue, setVue] = useState<Vue>(vueInitiale)
  if (vue === 'introduction')
    return (
      <Introduction
        surFin={() => {
          marquerVu(SUJET_INTRO)
          setVue('depart')
        }}
      />
    )
  if (vue === 'depart') return <EcranDepart surVoir={() => setVue('site')} />
  return <PageAccueil />
}
