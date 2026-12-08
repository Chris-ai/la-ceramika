export type Hex = {
  id?: string
  q: number
  r: number
  ownerTeamIndex: number | null
  isBase: boolean
  status?: string
  availableChallenges?: string[]
}

export type GameTeam = {
  id?: string
  color: string
  avatar: string
  turnOrder: number
  status?: string
  streak?: number
  bonusMoves?: number
}

export type FinalTeamStatistics = {
  teamId: string
  place: number
  ownedHexes: number
  duelWins: number
  capturedHexes: number
  longestStreak: number
}

export type Game = {
  finalStatistics?: FinalTeamStatistics[] | null
  winnerTeamId?: string | null
  gameId?: string
  status?: string
  currentTeamId?: string
  currentRound?: number
  resurrectionPending?: boolean
  baseMoveUsed?: boolean
  streakToBonus?: number
  hexes: Hex[]
  teams: GameTeam[]
  hexCount: number
  territoryTarget?: number | null
}

export type GameSummary = {
  gameId: string
  status: string
  currentRound: number
  createdAt: string
  updatedAt: string
  teams: Pick<GameTeam, 'color' | 'avatar'>[]
}
