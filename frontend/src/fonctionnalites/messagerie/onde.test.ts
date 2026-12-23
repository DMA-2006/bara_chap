import { describe, expect, it } from 'vitest'

import {
  BARRES_ONDE,
  formaterDuree,
  formaterTaille,
  genreDuFichier,
  lireGeste,
  ondeParDefaut,
  picsAudio,
  SEUIL_ANNULER,
  SEUIL_VERROUILLER,
} from './onde'

describe('onde d’une note vocale', () => {
  it('résume le signal en barres de 0 à 1, la plus haute à 1', () => {
    const signal = Float32Array.from({ length: 1000 }, (_, i) => (i < 500 ? 0.05 : 0.4) * Math.sin(i))
    const pics = picsAudio(signal, 10)
    expect(pics).toHaveLength(10)
    expect(Math.max(...pics)).toBeCloseTo(1)
    expect(pics[0]!).toBeLessThan(pics[9]!)
    expect(pics.every((p) => p > 0 && p <= 1)).toBe(true)
  })

  it('le silence se voit quand même', () => {
    expect(picsAudio(new Float32Array(400), 8).every((p) => p > 0)).toBe(true)
    expect(picsAudio([], 5)).toHaveLength(5)
  })

  it('moins d’échantillons que de barres', () => {
    expect(picsAudio([0.2, 0.5], 6)).toHaveLength(6)
  })

  it('une onde de repli de la bonne longueur', () => {
    const onde = ondeParDefaut()
    expect(onde).toHaveLength(BARRES_ONDE)
    expect(onde.every((p) => p > 0 && p < 1)).toBe(true)
  })
})

describe('durées et tailles', () => {
  it.each([
    [0, '0:00'],
    [7.9, '0:07'],
    [62, '1:02'],
    [Number.NaN, '0:00'],
    [Number.POSITIVE_INFINITY, '0:00'],
  ])('%s s → %s', (secondes, attendu) => {
    expect(formaterDuree(secondes)).toBe(attendu)
  })

  it('tailles en Ko puis en Mo', () => {
    expect(formaterTaille(300)).toBe('1 Ko')
    expect(formaterTaille(820 * 1024)).toBe('820 Ko')
    expect(formaterTaille(2.4 * 1024 * 1024)).toBe('2,4 Mo')
  })
})

describe('gestes du bouton micro', () => {
  it('glisser à gauche annule, vers le haut verrouille', () => {
    expect(lireGeste(-SEUIL_ANNULER, 0)).toBe('annuler')
    expect(lireGeste(0, -SEUIL_VERROUILLER)).toBe('verrouiller')
    expect(lireGeste(-30, -20)).toBeNull()
    expect(lireGeste(200, 0)).toBeNull()
  })

  it('en diagonale, le geste le plus franc l’emporte', () => {
    expect(lireGeste(-SEUIL_ANNULER * 2, -SEUIL_VERROUILLER)).toBe('annuler')
    expect(lireGeste(-SEUIL_ANNULER, -SEUIL_VERROUILLER * 2)).toBe('verrouiller')
  })
})

describe('fichiers joints', () => {
  it('photos et PDF seulement', () => {
    expect(genreDuFichier({ type: 'image/jpeg', name: 'a.jpg' })).toBe('photo')
    expect(genreDuFichier({ type: 'application/pdf', name: 'devis.pdf' })).toBe('document')
    expect(genreDuFichier({ type: '', name: 'Devis.PDF' })).toBe('document')
    expect(genreDuFichier({ type: 'text/html', name: 'page.html' })).toBeNull()
  })
})
