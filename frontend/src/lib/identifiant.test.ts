import { afterEach, describe, expect, it, vi } from 'vitest'

import { nouvelIdentifiant } from './identifiant'

const FORME_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('nouvelIdentifiant', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('fabrique un UUID v4 même sans crypto.randomUUID (http sur le réseau local)', () => {
    // Le vrai générateur, gardé avant de retirer randomUUID.
    const original = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: (t: Uint8Array<ArrayBuffer>) => original.getRandomValues(t) })
    const [a, b] = [nouvelIdentifiant(), nouvelIdentifiant()]
    expect(a).toMatch(FORME_V4)
    expect(a).not.toBe(b)
  })

  it('utilise crypto.randomUUID quand il existe', () => {
    expect(nouvelIdentifiant()).toMatch(FORME_V4)
  })
})
