import { queryOptions } from '@tanstack/react-query'
import { apiRequest } from '@/shared/api/apiClient'
import type { FinalTeamStatistics, Game, GameSummary } from '../model/types'

export const ACTIVE_GAME_KEY = 'la-ceramica.active-game-id'

export const gameQueryKey = (gameId: string) => ['game', gameId] as const

export const gameQueryOptions = (gameId: string) =>
  queryOptions({
    queryKey: gameQueryKey(gameId),
    queryFn: () => apiRequest<Game>(`/games/${gameId}`),
  })

export const manualSummaryQueryOptions = (gameId: string) =>
  queryOptions({
    queryKey: ['game-manual-summary', gameId] as const,
    queryFn: () => apiRequest<FinalTeamStatistics[] | null>(`/games/${gameId}/manual-summary`),
    refetchInterval: (query) => (query.state.data ? false : 2000),
    retry: false,
  })

export const recentGamesQueryOptions = () =>
  queryOptions({
    queryKey: ['games', 'recent'] as const,
    queryFn: () => apiRequest<GameSummary[]>('/games?limit=10'),
  })

export const activeGameQueryOptions = () =>
  queryOptions({
    queryKey: ['games', 'active'] as const,
    queryFn: () => apiRequest<GameSummary | null>('/games/active'),
  })
