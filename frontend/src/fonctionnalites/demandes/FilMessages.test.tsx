import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Message } from '@/api/demandes'
import { afficherAvecRouteur } from '@/test/routeur'
import { serveur, url } from '@/test/serveur'

import { FilMessages } from './FilMessages'

const DEMANDE = '00000000-0000-4000-8000-000000000001'

const message = (n: number, champs: Partial<Message>): Message => ({
  numero: n,
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  canal: 'client',
  reparateur_id: null,
  emetteur: 'barachap',
  de_moi: false,
  type: 'texte',
  contenu: null,
  piece_jointe: null,
  cree_le: '2026-12-20T09:00:00Z',
  ...champs,
})

function fil(messages: Message[]) {
  serveur.use(
    http.get(url('/api/v1/demandes/:id/messages'), () => HttpResponse.json(messages)),
    http.get(url('/api/v1/pieces-jointes/:id/contenu'), () => new HttpResponse(new Blob(['x']))),
  )
}

/** jsdom n'a pas de micro : on en simule un, sans enregistrer. */
function simulerMicro() {
  vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true })
  vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn() } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('FilMessages', () => {
  it('affiche le texte, la note vocale avec son lecteur et le document avec son nom', async () => {
    fil([
      message(1, { contenu: 'Bonjour, voici le devis.' }),
      message(2, {
        type: 'document',
        piece_jointe: {
          id: '00000000-0000-4000-8000-0000000000d1',
          type: 'document',
          type_mime: 'application/pdf',
          taille: 2.4 * 1024 * 1024,
          nom: 'Devis plomberie.pdf',
        },
      }),
      message(3, {
        type: 'vocal',
        de_moi: true,
        piece_jointe: {
          id: '00000000-0000-4000-8000-0000000000a1',
          type: 'vocal',
          type_mime: 'audio/ogg',
          taille: 9000,
        },
      }),
    ])
    await afficherAvecRouteur(<FilMessages demandeId={DEMANDE} envois={[]} />)

    expect(await screen.findByText('Bonjour, voici le devis.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Télécharger Devis plomberie.pdf' })).toHaveTextContent('PDF · 2,4 Mo')
    expect(await screen.findByRole('button', { name: 'Écouter la note vocale' })).toBeEnabled()
    expect(screen.getByRole('slider', { name: 'Position dans la note vocale' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vitesse de lecture : ×1' })).toBeInTheDocument()
  })

  it('sans texte, le bouton est un micro ; avec du texte, il envoie', async () => {
    simulerMicro()
    fil([])
    const utilisateur = userEvent.setup()
    await afficherAvecRouteur(<FilMessages demandeId={DEMANDE} envois={[]} />)

    expect(await screen.findByRole('button', { name: /Note vocale : maintenir pour parler/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Joindre une photo ou un document PDF' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Prendre une photo' })).toBeInTheDocument()

    await utilisateur.type(screen.getByLabelText('Votre message'), 'Merci')
    expect(screen.getByRole('button', { name: 'Envoyer le message' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /Note vocale/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prendre une photo' })).not.toBeInTheDocument()
  })

  it('refuse un fichier qui n’est ni une photo ni un PDF', async () => {
    fil([])
    const utilisateur = userEvent.setup({ applyAccept: false })
    const { container } = await afficherAvecRouteur(<FilMessages demandeId={DEMANDE} envois={[]} />)
    await screen.findByRole('button', { name: 'Joindre une photo ou un document PDF' })

    const champ = container.querySelector<HTMLInputElement>('input[type="file"][multiple]')!
    await utilisateur.upload(champ, new File(['<html>'], 'page.html', { type: 'text/html' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('On peut joindre des photos et des documents PDF.')
  })
})
