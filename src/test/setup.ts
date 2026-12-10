import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'

import { serveur } from './serveur'

beforeAll(() => serveur.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  serveur.resetHandlers()
})
afterAll(() => serveur.close())
