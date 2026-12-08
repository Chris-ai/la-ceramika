import type { Game } from '@/entities/game'

export function getBoardTurn(game: Game) {
  const activeTeamIndex = Math.max(
    0,
    game.teams.findIndex((team) => team.id === game.currentTeamId),
  )
  const activeTeam = game.teams[activeTeamIndex]
  const actionCount =
    activeTeam.status === 'PURGATORY' || game.status === 'FINISHED'
      ? 0
      : (game.baseMoveUsed ? 0 : 1) + (activeTeam.bonusMoves ?? 0)

  return { activeTeamIndex, activeTeam, actionCount }
}
