import { describe, expect, it } from 'vitest'

import {
  ajuster,
  avecCurseur,
  depuisSaisie,
  messageBornes,
  trierParametres,
  formaterParametre,
  rubriqueDuParametre,
  uniteDuParametre,
  versSaisie,
  libelleCourt,
} from './valeurs-parametres'

describe('uniteDuParametre', () => {
  it.each([
    ['marge_min_taux', 'taux'],
    ['cible_litiges_taux', 'taux'],
    ['marge_min_montant', 'fcfa'],
    ['diagnostic_prix_client', 'fcfa'],
    ['garantie_jours', 'jours'],
    ['jours_ouvres_par_semaine', 'jours'],
    ['devis_validite_heures', 'heures'],
    ['cible_delai_devis_minutes', 'minutes'],
    ['heure_ouverture', 'heure'],
    ['preuves_photos_min', 'nombre'],
  ])('%s → %s', (cle, unite) => {
    expect(uniteDuParametre(cle)).toBe(unite)
  })
})

describe('rubriqueDuParametre', () => {
  it.each([
    ['acompte_taux', 'prix'],
    ['plafond_encours_defaut', 'prix'],
    ['relance_1_jours', 'delais'],
    ['heure_fermeture', 'fonctionnement'],
    ['jours_ouvres_par_semaine', 'fonctionnement'],
    ['cible_marge_taux', 'objectifs'],
    ['inconnu', 'autres'],
  ])('%s → %s', (cle, rubrique) => {
    expect(rubriqueDuParametre(cle)).toBe(rubrique)
  })
})

describe('saisie des taux en pour cent', () => {
  it('montre 205 ‰ comme 20,5 %', () => {
    expect(versSaisie(205, 'taux')).toBe('20,5')
    expect(formaterParametre(205, 'taux')).toBe('20,5 %')
  })

  it('relit la virgule ou le point sans erreur d’arrondi', () => {
    expect(depuisSaisie('20,5', 'taux')).toBe(205)
    expect(depuisSaisie('0.1', 'taux')).toBe(1)
    expect(depuisSaisie('12', 'taux')).toBe(120)
  })

  it('refuse plus d’une décimale ou un nombre négatif', () => {
    expect(depuisSaisie('12,55', 'taux')).toBeNull()
    expect(depuisSaisie('-3', 'taux')).toBeNull()
  })
})

describe('saisie des entiers', () => {
  it('accepte les espaces de milliers', () => {
    expect(depuisSaisie('300 000', 'fcfa')).toBe(300000)
    expect(depuisSaisie('1\u202f000', 'fcfa')).toBe(1000)
  })

  it('refuse une décimale, un texte ou un champ vide', () => {
    expect(depuisSaisie('2,5', 'jours')).toBeNull()
    expect(depuisSaisie('abc', 'nombre')).toBeNull()
    expect(depuisSaisie('', 'heures')).toBeNull()
  })

  it('accorde l’unité', () => {
    expect(formaterParametre(1, 'jours')).toBe('1 jour')
    expect(formaterParametre(48, 'heures')).toBe('48 heures')
    expect(formaterParametre(8, 'heure')).toBe('8 h')
  })
})

describe('édition simple', () => {
  it('range l’argent dans un ordre de lecture', () => {
    const cles = ['plafond_encours_defaut', 'zz_inconnu', 'marge_min_taux', 'acompte_taux'].map((cle) => ({ cle }))
    expect(trierParametres(cles).map((p) => p.cle)).toEqual([
      'acompte_taux',
      'marge_min_taux',
      'plafond_encours_defaut',
      'zz_inconnu',
    ])
  })

  it('propose un curseur seulement quand on peut viser', () => {
    expect(avecCurseur(0, 700, 'taux')).toBe(true)
    expect(avecCurseur(0, 365, 'jours')).toBe(true)
    expect(avecCurseur(0, 100_000_000, 'fcfa')).toBe(false)
  })

  it('reste dans les bornes et les dit dans l’unité', () => {
    expect(ajuster(-5, 0, 700)).toBe(0)
    expect(ajuster(800, 0, 700)).toBe(700)
    expect(messageBornes(0, 700, 'taux')).toBe('Entre 0 % et 70 %')
  })
})

describe('libelleCourt', () => {
  it('met le code de règle à part et retire ce que la valeur dit déjà', () => {
    expect(libelleCourt('RG6 : acompte, en pour mille du prix client (400 = 40 %)')).toEqual({
      code: 'RG6',
      texte: 'Acompte du prix client',
    })
    expect(libelleCourt('RG2 : marge minimale par intervention, en FCFA')).toEqual({
      code: 'RG2',
      texte: 'Marge minimale par intervention',
    })
    expect(libelleCourt('RG14 : frais dus si le client annule après l’affectation (FCFA)')).toEqual({
      code: 'RG14',
      texte: 'Frais dus si le client annule après l’affectation',
    })
  })

  it('retire « Cible : » et « (pour mille) » des objectifs', () => {
    expect(libelleCourt('Cible : devis acceptés sur devis envoyés (pour mille)')).toEqual({
      code: null,
      texte: 'Devis acceptés sur devis envoyés',
    })
  })

  it('laisse un libellé simple tel quel', () => {
    expect(libelleCourt('Fin des heures ouvrées')).toEqual({ code: null, texte: 'Fin des heures ouvrées' })
  })
})
