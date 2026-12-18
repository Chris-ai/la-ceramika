import { useEffect, useEffectEvent } from 'react'
import type { Game } from '@/entities/game'
import { useDuelController, type Duel, type DuelCommand } from '@/features/duel-control'

import { DuelView } from './DuelView'
import './DuelScreen.css'

export function DuelGameScreen({
  initialDuel,
  onGameUpdated,
  onReturn,
}: {
  initialDuel: Duel
  onGameUpdated(game: Game): void
  onReturn(): void
}) {
  const { snapshot, transport, isStarting, isPromptLoading, error, begin, pass, switchPlayer, retryFinish } =
    useDuelController(initialDuel, onGameUpdated)

  const handleCommand = useEffectEvent((command: DuelCommand, duelId: string) => {
    if (snapshot.duel?.id !== duelId) return
    if (command === 'START' && snapshot.phase === 'INTRO' && !isStarting) void begin().catch(() => undefined)
    if (command === 'PASS' && snapshot.phase === 'ACTIVE' && !isPromptLoading)
      void pass().catch(() => undefined)
    if (command === 'SWITCH' && snapshot.phase === 'ACTIVE' && !isPromptLoading)
      void switchPlayer().catch(() => undefined)
    if (command === 'RETURN' && snapshot.phase === 'RESULT') onReturn()
  })
  useEffect(() => {
    return transport.subscribe((message) => {
      if (message.kind === 'COMMAND') handleCommand(message.command, message.duelId)
    })
  }, [transport])
  return (
    <div className="duel-game-screen">
      <DuelView snapshot={snapshot} />
      {error && (
        <div className="duel-error" role="alert">
          {error}
          {retryFinish && (
            <button type="button" onClick={retryFinish}>
              Ponów zapis wyniku
            </button>
          )}
        </div>
      )}
    </div>
  )
}
