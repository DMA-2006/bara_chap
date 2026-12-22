import { afterEach, describe, expect, it, vi } from 'vitest'

import { ErreurApi } from '@/api/erreurs'

import { deconnecterPartout } from './securite'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('deconnecterPartout', () => {
  it('appelle POST /auth/deconnexion-partout et accepte une réponse vide', async () => {
    const appel = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', appel)

    await deconnecterPartout()

    expect(appel).toHaveBeenCalledOnce()
    const [adresse, options] = appel.mock.calls[0] ?? []
    expect(String(adresse)).toMatch(/\/api\/v1\/auth\/deconnexion-partout$/)
    expect(options?.method).toBe('POST')
  })

  it('lève une ErreurApi quand le serveur refuse', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ detail: 'Non', code: 'non_authentifie' }, { status: 401 })),
    )
    await expect(deconnecterPartout()).rejects.toBeInstanceOf(ErreurApi)
  })

  it('signale le réseau absent', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('hors ligne')))
    await expect(deconnecterPartout()).rejects.toBeInstanceOf(ErreurApi)
  })
})
