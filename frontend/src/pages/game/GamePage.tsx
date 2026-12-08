import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  ACTIVE_GAME_KEY,
  gameQueryKey,
  gameQueryOptions,
  manualSummaryQueryOptions,
  type Game,
} from '@/entities/game'
import { createDuelTransport } from '@/features/duel-control'
import { GameBoard, HexMap } from '@/widgets/game-board'
import { MapLoading } from '@/widgets/map-loading'
import { GameStatistics, GameVictory } from '@/widgets/game-victory'

export function GamePage() {
  const { gameId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const gameQuery = useQuery(gameQueryOptions(gameId ?? ''))
  const manualSummary = useQuery({
    ...manualSummaryQueryOptions(gameId ?? ''),
    enabled: Boolean(gameId && gameQuery.data?.status === 'ACTIVE'),
    refetchIntervalInBackground: true,
  })
  useEffect(() => {
    if (!gameId || typeof BroadcastChannel === 'undefined') return
    const transport = createDuelTransport(gameId)
    const unsubscribe = transport.subscribe((message) => {
      if (message.kind === 'GAME_UPDATED') {
        void queryClient.invalidateQueries({ queryKey: gameQueryKey(gameId) })
        void queryClient.invalidateQueries({ queryKey: manualSummaryQueryOptions(gameId).queryKey })
        void queryClient.invalidateQueries({ queryKey: ['duel-recovery', gameId] })
      }
    })
    return () => {
      unsubscribe()
      transport.close()
    }
  }, [gameId, queryClient])

  if (!gameId) return <Navigate to="/" replace />
  if (gameQuery.isPending) return <MapLoading />
  if (gameQuery.isError || !gameQuery.data) {
    localStorage.removeItem(ACTIVE_GAME_KEY)
    return (
      <main className="page-error" role="alert">
        <strong>Nie udało się wczytać gry.</strong>
        <button type="button" onClick={() => void gameQuery.refetch()}>
          Spróbuj ponownie
        </button>
      </main>
    )
  }

  const updateGame = (game: Game) => queryClient.setQueryData(gameQueryKey(gameId), game)
  const game = gameQuery.data
  const statistics = game.finalStatistics ?? manualSummary.data
  function closeGame() {
    if (localStorage.getItem(ACTIVE_GAME_KEY) === gameId) localStorage.removeItem(ACTIVE_GAME_KEY)
    void queryClient.invalidateQueries({ queryKey: ['games'] })
    navigate('/', { replace: true })
  }
  if (statistics) {
    return (
      <>
        <main className="board-screen">
          <HexMap game={game} />
        </main>
        <GameStatistics key={gameId} teams={game.teams} statistics={statistics} onClose={closeGame} />
      </>
    )
  }
  const winner =
    game.status === 'FINISHED' ? game.teams.find((team) => team.id === game.winnerTeamId) : undefined
  return (
    <>
      <GameBoard map={game} onGameUpdated={updateGame} />
      {winner && <GameVictory winner={winner} onFinish={closeGame} />}
    </>
  )
}
