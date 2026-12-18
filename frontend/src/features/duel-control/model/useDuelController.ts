import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { Game } from '@/entities/game'
import { finishDuel, nextDuelPrompt, startDuel, type Duel } from '../api/duelApi'
import { createLiveDuelTransport } from './duelLive'
import { attackerWinsWhenPromptsRunOut, duelSnapshot, useDuelStore } from './duelStore'

export function useDuelController(initialDuel: Duel, onGameUpdated: (game: Game) => void) {
  const snapshot = useDuelStore()
  const finishing = useRef(false)
  const changingPrompt = useRef(false)
  const [exhaustionResult, setExhaustionResult] = useState<{ duelId: string; winnerId: string } | null>(null)
  const exhaustionWinnerId = exhaustionResult?.duelId === snapshot.duel?.id ? exhaustionResult?.winnerId : null
  const [retryIndex, setRetryIndex] = useState(0)
  const transport = useMemo(() => createLiveDuelTransport(initialDuel.gameId, 'screen'), [initialDuel.gameId])
  const startMutation = useMutation({ mutationFn: startDuel })
  const promptMutation = useMutation({ mutationFn: nextDuelPrompt })
  const finishMutation = useMutation({
    mutationFn: ({ duel, winnerId }: { duel: Duel; winnerId: string }) => finishDuel(duel, winnerId),
  })

  useEffect(() => {
    useDuelStore.getState().setDuel(initialDuel)
    const unsubscribe = transport.subscribe((message) => {
      if (message.kind === 'REQUEST_SNAPSHOT' || (message.kind === 'CONNECTION' && message.connected))
        transport.publish(duelSnapshot())
    })
    transport.publish(duelSnapshot())
    return () => {
      unsubscribe()
      useDuelStore.getState().reset()
      transport.publish(duelSnapshot())
      transport.close()
    }
  }, [initialDuel, transport])

  useEffect(() => {
    transport.publish(duelSnapshot())
  }, [
    snapshot.duel,
    snapshot.phase,
    snapshot.attackerMs,
    snapshot.defenderMs,
    snapshot.activeTeamId,
    snapshot.winnerTeamId,
    transport,
  ])

  useEffect(() => {
    if (snapshot.phase !== 'ACTIVE' || !snapshot.duel || exhaustionWinnerId) return
    let previous = performance.now()
    const interval = window.setInterval(() => {
      const now = performance.now()
      const delta = now - previous
      previous = now
      if (changingPrompt.current || finishing.current) return
      const state = useDuelStore.getState()
      if (state.activeTeamId === state.duel?.attacker.id) {
        state.setTimers(Math.max(0, state.attackerMs - delta), state.defenderMs)
      } else {
        state.setTimers(state.attackerMs, Math.max(0, state.defenderMs - delta))
      }
    }, 100)
    return () => window.clearInterval(interval)
  }, [snapshot.phase, snapshot.duel, exhaustionWinnerId])

  useEffect(() => {
    if (snapshot.phase !== 'ACTIVE' || finishing.current || !snapshot.duel) return
    const timeoutWinnerId =
      snapshot.attackerMs <= 0
        ? snapshot.duel.defender.id
        : snapshot.defenderMs <= 0
          ? snapshot.duel.attacker.id
          : null
    const winnerId = exhaustionWinnerId ?? timeoutWinnerId
    if (!winnerId) return
    finishing.current = true
    void finishMutation
      .mutateAsync({ duel: snapshot.duel, winnerId })
      .then(({ game }) => {
        onGameUpdated(game)
        useDuelStore.getState().finish(winnerId)
      })
      .catch(() => undefined)
  }, [
    snapshot.attackerMs,
    snapshot.defenderMs,
    snapshot.phase,
    snapshot.duel,
    exhaustionWinnerId,
    onGameUpdated,
    finishMutation,
    retryIndex,
  ])

  async function begin() {
    if (!snapshot.duel) return
    await startMutation.mutateAsync(snapshot.duel)
    useDuelStore.getState().start()
  }

  async function switchPlayer() {
    await advancePrompt(false)
  }

  async function advancePrompt(passing: boolean) {
    const state = useDuelStore.getState()
    if (
      !state.duel ||
      state.phase !== 'ACTIVE' ||
      state.attackerMs <= 0 ||
      state.defenderMs <= 0 ||
      changingPrompt.current ||
      finishing.current ||
      exhaustionWinnerId
    ) return
    changingPrompt.current = true
    try {
      if (state.duel.type === 'IDENTIFY') {
        const duel = await promptMutation.mutateAsync(state.duel)
        const current = useDuelStore.getState()
        if (current.duel?.id !== state.duel.id || current.phase !== 'ACTIVE' || finishing.current) return
        if (!duel) {
          if (passing) useDuelStore.getState().pass()
          const { attackerMs, defenderMs } = useDuelStore.getState()
          const attackerWins = attackerWinsWhenPromptsRunOut(attackerMs, defenderMs)
          setExhaustionResult({
            duelId: state.duel.id,
            winnerId: attackerWins ? state.duel.attacker.id : state.duel.defender.id,
          })
          return
        }
        useDuelStore.getState().updateDuel(duel)
      }
      if (passing) useDuelStore.getState().pass()
      else useDuelStore.getState().switchPlayer()
    } finally {
      changingPrompt.current = false
    }
  }

  const mutationError = startMutation.error ?? promptMutation.error ?? finishMutation.error

  return {
    snapshot,
    transport,
    retryFinish: finishMutation.isError
      ? () => {
          finishing.current = false
          setRetryIndex((value) => value + 1)
        }
      : undefined,
    isStarting: startMutation.isPending,
    isPromptLoading: promptMutation.isPending,
    error:
      mutationError instanceof Error
        ? mutationError.message
        : mutationError
          ? 'Nie udało się wykonać akcji pojedynku.'
          : null,
    begin,
    pass: () => advancePrompt(true),
    switchPlayer,
  }
}
