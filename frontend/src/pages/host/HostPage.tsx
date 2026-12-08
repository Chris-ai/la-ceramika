import { useCallback, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ACTIVE_GAME_KEY, gameQueryKey, gameQueryOptions, type Game } from '@/entities/game'
import { createDuelTransport } from '@/features/duel-control'
import { apiRequest } from '@/shared/api/apiClient'
import { Button } from '@/shared/ui/button'
import { DuelHostPanel } from '@/widgets/duel-screen'
import { HexMap, HostHexActions } from '@/widgets/game-board'
import { GameStatistics } from '@/widgets/game-victory'
import './HostPage.css'

function HostMap({ game, gameId }: { game: Game; gameId: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [selection, setSelection] = useState<{
    hexId: string
    ownerTeamId: string
    anchor: SVGGElement
  } | null>(null)
  const closeActions = useCallback(() => setSelection(null), [])

  async function publishUpdate(updated: Game) {
    closeActions()
    await queryClient.cancelQueries({ queryKey: gameQueryKey(gameId) })
    queryClient.setQueryData(gameQueryKey(gameId), updated)
    if (typeof BroadcastChannel !== 'undefined') {
      const transport = createDuelTransport(gameId)
      transport.gameUpdated()
      transport.close()
    }
  }

  const finish = useMutation({
    mutationFn: () => apiRequest<Game>(`/games/${gameId}/finish`, { method: 'POST' }),
    onSuccess: publishUpdate,
  })
  return (
    <main className="board-screen">
      <HexMap
        game={game}
        canSelectHex={(hex) =>
          !game.finalStatistics && hex.status === 'ACTIVE' && hex.ownerTeamIndex !== null
        }
        onSelect={(hex, _, anchor) => {
          const ownerTeamId = hex.ownerTeamIndex === null ? undefined : game.teams[hex.ownerTeamIndex]?.id
          if (!hex.id || !ownerTeamId) return
          const hexId = hex.id
          setSelection((selected) => (selected?.hexId === hexId ? null : { hexId, ownerTeamId, anchor }))
        }}
      />
      {selection && (
        <HostHexActions
          key={selection.hexId}
          game={game}
          gameId={gameId}
          {...selection}
          onClose={closeActions}
          onCorrected={(updated) => void publishUpdate(updated)}
        />
      )}
      {game.status === 'ACTIVE' && (
        <div className="host-finish-game">
          {finish.error && <p role="alert">{finish.error.message}</p>}
          <Button disabled={finish.isPending} onClick={() => finish.mutate()}>
            Zakończ grę
          </Button>
        </div>
      )}
      {game.finalStatistics && (
        <GameStatistics
          teams={game.teams}
          statistics={game.finalStatistics}
          onClose={() => {
            if (localStorage.getItem(ACTIVE_GAME_KEY) === gameId) localStorage.removeItem(ACTIVE_GAME_KEY)
            void queryClient.invalidateQueries({ queryKey: ['games'] })
            navigate('/', { replace: true })
          }}
        />
      )}
    </main>
  )
}

function HostGame({ gameId }: { gameId: string }) {
  const { data: game } = useQuery({
    ...gameQueryOptions(gameId),
    retry: false,
    refetchInterval: 1000,
  })

  if (game?.finalStatistics) return <HostMap game={game} gameId={gameId} />
  return <DuelHostPanel gameId={gameId}>{game && <HostMap game={game} gameId={gameId} />}</DuelHostPanel>
}

export function HostPage() {
  const { gameId } = useParams()
  return gameId ? <HostGame key={gameId} gameId={gameId} /> : <Navigate to="/" replace />
}
