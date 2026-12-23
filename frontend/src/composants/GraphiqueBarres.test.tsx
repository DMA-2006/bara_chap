import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { GraphiqueBarres } from './GraphiqueBarres'

const DONNEES = [
  { libelle: 'juil.', valeur: 12_000 },
  { libelle: 'août', valeur: 0 },
  { libelle: 'sept.', valeur: 48_000 },
  { libelle: 'oct.', valeur: 20_000 },
]
const format = (n: number) => `${n} F`

describe('GraphiqueBarres', () => {
  it('résume les données pour les lecteurs d’écran et les détaille dans un tableau', () => {
    render(<GraphiqueBarres donnees={DONNEES} format={format} titre="Dépenses" />)

    const graphique = screen.getByRole('img')
    expect(graphique).toHaveAccessibleName(
      'Dépenses, de juil. à oct. ; oct. : 20000 F ; le plus haut : 48000 F (sept.). Détail dans le tableau qui suit.',
    )
    const tableau = screen.getByRole('table', { name: 'Dépenses' })
    expect(within(tableau).getAllByRole('row')).toHaveLength(4)
    expect(within(tableau).getByRole('rowheader', { name: 'août' })).toBeInTheDocument()
    expect(within(tableau).getByText('0 F')).toBeInTheDocument()
  })

  it('ne dessine pas de barre pour une valeur nulle et écrit la valeur courante', () => {
    const { container } = render(<GraphiqueBarres donnees={DONNEES} format={format} />)
    expect(container.querySelectorAll('svg path')).toHaveLength(3)
    expect(container.querySelector('svg')).toHaveTextContent('20000 F')
  })

  it('montre la valeur d’une autre barre au clavier', () => {
    render(<GraphiqueBarres donnees={DONNEES} format={format} />)
    const graphique = screen.getByRole('img')
    fireEvent.focus(graphique)
    fireEvent.keyDown(graphique, { key: 'ArrowLeft' })
    expect(graphique).toHaveTextContent('48000 F')
  })

  it('reste lisible sans données', () => {
    render(<GraphiqueBarres donnees={[]} titre="Gains" />)
    expect(screen.getByRole('img')).toHaveAccessibleName('Gains : aucune donnée.')
  })
})
