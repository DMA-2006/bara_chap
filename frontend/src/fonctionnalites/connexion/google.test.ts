import { afterEach, describe, expect, it } from 'vitest'

import { chargerGoogle, SCRIPT_GOOGLE } from './google'

function scriptsGoogle() {
  return [...document.head.querySelectorAll('script')].filter((script) => script.src === SCRIPT_GOOGLE)
}

afterEach(() => {
  for (const script of scriptsGoogle()) script.remove()
  delete window.google
})

describe('chargerGoogle', () => {
  it('ajoute le script de Google une seule fois, et réessaie après un échec', async () => {
    const premier = chargerGoogle()
    expect(chargerGoogle()).toBe(premier)
    expect(scriptsGoogle()).toHaveLength(1)

    scriptsGoogle()[0]?.dispatchEvent(new Event('error'))
    await expect(premier).rejects.toThrow()
    expect(scriptsGoogle()).toHaveLength(0)

    const second = chargerGoogle()
    expect(second).not.toBe(premier)
    const identite = { initialize: () => {}, renderButton: () => {} }
    window.google = { accounts: { id: identite } }
    scriptsGoogle()[0]?.dispatchEvent(new Event('load'))
    await expect(second).resolves.toBe(identite)
  })
})
