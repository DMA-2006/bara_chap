import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Anneaux } from './Anneaux'
import { ChiffreAnime } from './ChiffreAnime'
import { Donut } from './Donut'
import { Jauge } from './Jauge'
import { RadarGraphique } from './RadarGraphique'
import { Rosace } from './Rosace'

describe('graphiques accessibles', () => {
  it('résume les anneaux en une phrase et les détaille dans un tableau masqué', () => {
    render(
      <Anneaux
        titre="Mes demandes"
        anneaux={[
          { libelle: 'En cours', part: 8 / 12, couleur: '#0A84FF', valeur: '8' },
          { libelle: 'Terminées', part: 0, couleur: '#2CA94B', valeur: '0' },
        ]}
      />,
    )
    expect(screen.getByRole('img', { name: 'Mes demandes : En cours 8 (67 %), Terminées 0 (0 %).' })).toBeVisible()
    expect(screen.getByRole('table', { name: 'Mes demandes' })).toHaveTextContent('En cours8 (67 %)')
  })

  it('donne au donut des pourcentages dont la somme fait 100 et regroupe les petites parts', () => {
    render(
      <Donut
        titre="Par service"
        maxLegende={3}
        parts={[
          { libelle: 'Plomberie', valeur: 5, couleur: '#0A84FF' },
          { libelle: 'Électricité', valeur: 3, couleur: '#FFB800' },
          { libelle: 'Peinture', valeur: 1, couleur: '#FF2D55' },
          { libelle: 'Soudure', valeur: 1, couleur: '#FF453A' },
        ]}
      />,
    )
    expect(
      screen.getByRole('img', { name: 'Par service : Plomberie 5 (50 %), Électricité 3 (30 %), Autres 2 (20 %).' }),
    ).toBeVisible()
    expect(screen.getByText('10')).toBeVisible()
  })

  it('lit le radar axe par axe', () => {
    render(
      <RadarGraphique
        titre="Mon profil"
        couleur="#AF52DE"
        axes={[
          { libelle: 'Photo', part: 1, valeur: 'Oui' },
          { libelle: 'Badges', part: 0.6, valeur: '3/5' },
          { libelle: 'Zones', part: 0.1, valeur: '1' },
        ]}
      />,
    )
    expect(screen.getByRole('img', { name: 'Mon profil : Photo Oui, Badges 3/5, Zones 1.' })).toBeVisible()
  })

  it('lit la jauge et la rosace', () => {
    render(
      <>
        <Jauge part={0.5} couleur="#2CA94B" repere={0.8} resume="Taux de réponse : 50 %">
          50 %
        </Jauge>
        <Rosace
          titre="Gains par mois"
          donnees={[
            { libelle: 'nov', valeur: 0 },
            { libelle: 'déc', valeur: 8000 },
          ]}
        />
      </>,
    )
    expect(screen.getByRole('img', { name: 'Taux de réponse : 50 %' })).toBeVisible()
    expect(screen.getByRole('img', { name: /^Gains par mois : nov 0, déc 8\s000\.$/u })).toBeVisible()
  })

  it('annonce directement la valeur finale d’un chiffre animé', () => {
    render(<ChiffreAnime valeur={127000} format={(n) => `${n} F`} />)
    expect(screen.getByText('127000 F', { selector: '.sr-only' })).toBeInTheDocument()
  })
})
