import { render, screen, fireEvent, act, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import BlindTestLobby from './BlindTestLobby'
import type { BlindtestGameStatePayload, BlindtestRevealPayload, BlindtestRoundStartedPayload } from '../types'

type Handlers = {
  onGameState?: (payload: BlindtestGameStatePayload) => void
  onRoundStarted?: (payload: BlindtestRoundStartedPayload) => void
  onReveal?: (payload: BlindtestRevealPayload) => void
}

// Socket mocké : capture les handlers passés à `connect` pour simuler les
// messages serveur, et espionne `sendGuess` (spec-blindtest-late-guess-round-guard).
const socketMock = vi.hoisted(() => ({
  handlers: {} as Handlers,
  sendGuess: vi.fn(),
}))

vi.mock('../lib/blindtestSocket', () => ({
  BlindtestSocket: class {
    connect(_code: string, _pseudo: string, handlers: Handlers) {
      socketMock.handlers = handlers
    }
    sendGuess = socketMock.sendGuess
    sendStartGame = vi.fn()
    sendRestartGame = vi.fn()
    disconnect = vi.fn()
  },
}))

vi.mock('../lib/youtubePlayer', () => ({
  createReusablePlayer: vi.fn(() => ({ play: vi.fn(), stop: vi.fn(), setVolume: vi.fn(), destroy: vi.fn() })),
}))

function renderLobby(code = 'ABC123') {
  return render(
    <MemoryRouter initialEntries={[`/blindtest/${code}`]}>
      <Routes>
        <Route path="/blindtest/:code" element={<BlindTestLobby />} />
      </Routes>
    </MemoryRouter>
  )
}

function join() {
  fireEvent.change(screen.getByPlaceholderText('Ton pseudo'), { target: { value: 'Alice' } })
  fireEvent.click(screen.getByRole('button', { name: 'Rejoindre' }))
}

function roundStartedState(extra: Partial<BlindtestGameStatePayload> = {}): BlindtestGameStatePayload {
  return { players: ['Alice', 'Bob'], phase: 'round_started', host_pseudo: 'Alice', ...extra }
}

function roundStarted(trackId: number): BlindtestRoundStartedPayload {
  return { videoId: `vid-${trackId}`, startSeconds: 0, title: 'Titre', artist: 'Artiste', trackId }
}

function guessBob() {
  fireEvent.click(screen.getByRole('button', { name: 'Bob' }))
  fireEvent.click(screen.getByRole('button', { name: 'Valider ma réponse' }))
}

describe('BlindTestLobby — devinette liée au round (spec-blindtest-late-guess-round-guard)', () => {
  beforeEach(() => {
    socketMock.handlers = {}
    socketMock.sendGuess.mockReset()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('un joignant en cours de round envoie le track_id du game_state de join', () => {
    renderLobby()
    join()
    act(() => socketMock.handlers.onGameState?.(roundStartedState({ track_id: 5 })))

    guessBob()

    expect(socketMock.sendGuess).toHaveBeenCalledWith(5, ['Bob'])
  })

  it('envoie le trackId du round_started', () => {
    renderLobby()
    join()
    act(() => socketMock.handlers.onGameState?.(roundStartedState()))
    act(() => socketMock.handlers.onRoundStarted?.(roundStarted(9)))

    guessBob()

    expect(socketMock.sendGuess).toHaveBeenCalledWith(9, ['Bob'])
  })

  it('un nouveau round_started remplace le trackId précédent', () => {
    renderLobby()
    join()
    act(() => socketMock.handlers.onGameState?.(roundStartedState()))
    act(() => socketMock.handlers.onRoundStarted?.(roundStarted(9)))
    act(() => socketMock.handlers.onRoundStarted?.(roundStarted(10)))

    guessBob()

    expect(socketMock.sendGuess).toHaveBeenCalledTimes(1)
    expect(socketMock.sendGuess).toHaveBeenCalledWith(10, ['Bob'])
  })
})

describe('BlindTestLobby — révélation du propriétaire en fin de manche', () => {
  function playUntilReveal(extra: Partial<BlindtestRevealPayload> = {}) {
    renderLobby()
    join()
    act(() => socketMock.handlers.onGameState?.(roundStartedState()))
    act(() => socketMock.handlers.onRoundStarted?.(roundStarted(9)))
    act(() =>
      socketMock.handlers.onReveal?.({
        owner_pseudo: 'Bob',
        owner_pseudos: ['Bob'],
        scores: { Alice: 6, Bob: 3 },
        deltas: { Alice: 2, Bob: 1 },
        ...extra,
      })
    )
  }

  it('reste affichée après la coupure du son, avec la chanson et son propriétaire', () => {
    playUntilReveal()

    const card = screen.getByRole('status')
    expect(within(card).getByText('Bob')).toBeInTheDocument()
    expect(within(card).getByText('Titre — Artiste')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Valider ma réponse' })).not.toBeInTheDocument()
  })

  it('montre les points gagnés ou perdus et le passage de l’ancien au nouveau score', () => {
    playUntilReveal({ scores: { Alice: 6, Bob: 3, Chloe: -1 }, deltas: { Alice: 2, Bob: 1, Chloe: -1 } })

    const rows = screen.getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Alice.*\+2.*4 → 6/),
      expect.stringMatching(/Bob.*sa musique.*\+1.*2 → 3/),
      expect.stringMatching(/Chloe.*−1.*0 → −1/),
    ])
  })

  it('nomme tous les propriétaires', () => {
    playUntilReveal({ owner_pseudos: ['Bob', 'Chloe'] })

    expect(screen.getByRole('status')).toHaveTextContent('Bob et Chloe')
  })

  it('disparaît au round suivant', () => {
    playUntilReveal()
    act(() => socketMock.handlers.onGameState?.(roundStartedState({ phase: 'next_round' })))
    act(() => socketMock.handlers.onGameState?.(roundStartedState()))
    act(() => socketMock.handlers.onRoundStarted?.(roundStarted(10)))

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Valider ma réponse' })).toBeInTheDocument()
  })
})
