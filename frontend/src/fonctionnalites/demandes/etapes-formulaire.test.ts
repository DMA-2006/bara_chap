import { describe, expect, it } from 'vitest'

import { DERNIERE_ETAPE, ETAPES_FORMULAIRE, etapeDeLErreur } from './etapes-formulaire'

describe('étapes du formulaire de demande', () => {
  it('pose une question par écran, le récapitulatif en dernier', () => {
    expect(ETAPES_FORMULAIRE.map((e) => e.cle)).toEqual(['service', 'besoin', 'lieu', 'urgence', 'recap'])
    expect(DERNIERE_ETAPE).toBe(4)
  })

  it('retrouve l’étape d’un champ en erreur, même imbriqué', () => {
    expect(etapeDeLErreur(['description'])).toBe(1)
    expect(etapeDeLErreur(['lieu.quartier', 'categorie'])).toBe(0)
    expect(etapeDeLErreur(['lieu.contact_telephone'])).toBe(2)
    expect(etapeDeLErreur([])).toBeNull()
  })
})
