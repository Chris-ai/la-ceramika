import { apiRequest, jsonRequest } from '@/shared/api/apiClient'
import type { Game } from '@/entities/game'
import type { ChallengeType } from '@/entities/challenge'
import type { QuizQuestion } from '../model/quizData'
import type { RushTask } from '../model/rushData'
import type { MoreLessQuestion } from '../model/gambleData'

export type ChallengeAnswer = {
  choice?: string | null
  answers?: string[]
  timedOut?: boolean
}

export type ChallengeData = {
  challengeId: string
  type: ChallengeType
  gambleType: 'MORE_LESS' | 'ROULETTE' | null
  payload: QuizQuestion | RushTask | MoreLessQuestion | null
}

export const startChallenge = (gameId: string, hexId: string, type: ChallengeType) =>
  apiRequest<ChallengeData>(`/games/${gameId}/hexes/${hexId}/challenge`, jsonRequest('POST', { type }))

export const resolveChallenge = (
  gameId: string,
  hexId: string,
  type: ChallengeType,
  answer: ChallengeAnswer & { challengeId: string },
) =>
  apiRequest<{ game: Game; result: 'WIN' | 'LOSS' }>(
    `/games/${gameId}/hexes/${hexId}/challenge/${type}/result`,
    jsonRequest('POST', answer),
  )

export type RouletteSpinResult = {
  number: number
  color: 'RED' | 'BLACK' | 'GREEN'
  result: 'WIN' | 'LOSS'
  game: Game
}

export const spinRoulette = (gameId: string, hexId: string, choice: 'RED' | 'BLACK', challengeId: string) =>
  apiRequest<RouletteSpinResult>(
    `/games/${gameId}/hexes/${hexId}/roulette-spin`,
    jsonRequest('POST', { choice, challengeId }),
  )

export const startResurrection = (gameId: string) =>
  apiRequest<{ game: Game; hexId: string | null; challenge: ChallengeData | null }>(
    `/games/${gameId}/resurrection`,
    jsonRequest('POST', {}),
  )

export const getPendingChallenge = (gameId: string) =>
  apiRequest<{ hexId: string; challenge: ChallengeData } | null>(`/games/${gameId}/pending-challenge`)
