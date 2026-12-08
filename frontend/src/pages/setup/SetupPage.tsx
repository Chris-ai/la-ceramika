import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { ACTIVE_GAME_KEY, activeGameQueryOptions, gameQueryKey } from '@/entities/game'
import { createGame, GameSetupForm } from '@/features/create-game'
import { HostLinkButton } from '@/features/share-host-link'

function generateGameId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function SetupPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const createMutation = useMutation({ mutationFn: createGame })
  const [gameId] = useState(generateGameId)
  const routeState: unknown = location.state
  const confirmedGameId =
    routeState && typeof routeState === 'object' && 'confirmedGameId' in routeState
      ? routeState.confirmedGameId
      : null
  return (
    <GameSetupForm
      extraAction={<HostLinkButton gameId={gameId} />}
      onCancel={() => navigate('/')}
      onSubmit={async (payload) => {
        const active = await queryClient.fetchQuery({ ...activeGameQueryOptions(), staleTime: 0 })
        if (
          active &&
          active.gameId !== confirmedGameId &&
          !window.confirm('Rozpoczęcie nowej gry zarchiwizuje obecną partię. Kontynuować?')
        ) {
          throw new Error('Nie rozpoczęto nowej gry. Obecna partia pozostaje aktywna.')
        }
        const game = await createMutation.mutateAsync({
          ...payload,
          gameId,
          replaceActiveGameId: active?.gameId ?? null,
        })
        if (!game.gameId) throw new Error('Backend nie zwrócił identyfikatora gry.')
        localStorage.setItem(ACTIVE_GAME_KEY, game.gameId)
        queryClient.setQueryData(gameQueryKey(game.gameId), game)
        await queryClient.invalidateQueries({ queryKey: ['games'] })
        navigate(`/game/${game.gameId}`, { replace: true })
      }}
    />
  )
}
