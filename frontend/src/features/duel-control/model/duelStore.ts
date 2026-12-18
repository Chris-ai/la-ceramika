import { create } from 'zustand'
import { DUEL_TIME_MS, DUEL_PASS_PENALTY_MS } from './duelConfig.ts'
import type { Duel } from '../api/duelApi'
import type { DuelSnapshot } from './duelChannel'

type DuelState = DuelSnapshot & {
  setDuel(duel: Duel): void
  updateDuel(duel: Duel): void
  start(): void
  setTimers(attackerMs: number, defenderMs: number): void
  switchPlayer(): void
  pass(): void
  finish(winnerTeamId: string): void
  reset(): void
}

const empty: DuelSnapshot = {
  duel: null,
  phase: 'IDLE',
  attackerMs: DUEL_TIME_MS,
  defenderMs: DUEL_TIME_MS,
  activeTeamId: null,
  winnerTeamId: null,
}

export const useDuelStore = create<DuelState>((set) => ({
  ...empty,
  setDuel: (duel) =>
    set({
      ...empty,
      duel,
      phase: duel.status === 'ACTIVE' ? 'ACTIVE' : 'INTRO',
      activeTeamId: duel.attacker.id,
    }),
  updateDuel: (duel) => set({ duel }),
  start: () => set((state) => ({ phase: 'ACTIVE', activeTeamId: state.duel?.attacker.id ?? null })),
  setTimers: (attackerMs, defenderMs) => set({ attackerMs, defenderMs }),
  switchPlayer: () =>
    set((state) => ({
      activeTeamId:
        state.activeTeamId === state.duel?.attacker.id
          ? (state.duel?.defender.id ?? null)
          : (state.duel?.attacker.id ?? null),
    })),
  pass: () =>
    set((state) =>
      state.activeTeamId === state.duel?.attacker.id
        ? { attackerMs: Math.max(0, state.attackerMs - DUEL_PASS_PENALTY_MS) }
        : { defenderMs: Math.max(0, state.defenderMs - DUEL_PASS_PENALTY_MS) },
    ),
  finish: (winnerTeamId) => set({ phase: 'RESULT', winnerTeamId }),
  reset: () => set(empty),
}))

export const duelSnapshot = (): DuelSnapshot => {
  const { duel, phase, attackerMs, defenderMs, activeTeamId, winnerTeamId } = useDuelStore.getState()
  return { duel, phase, attackerMs, defenderMs, activeTeamId, winnerTeamId }
}

export function attackerWinsWhenPromptsRunOut(attackerMs: number, defenderMs: number): boolean {
  return attackerMs === defenderMs ? Math.random() < 0.5 : attackerMs > defenderMs
}
