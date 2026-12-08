import type { ChallengeAnswer } from '../api/challengeApi'
import { useState } from 'react'
import { randomGambleType, randomMoreLess } from '../model/gambleData'
import { MoreLessGame } from './MoreLessGame'
import { RouletteGame } from './RouletteGame'
import type { ChallengeCompletion } from './ChallengeAction'
import './GambleGame.css'

type GambleResult = 'WIN' | 'LOSS'

type GambleGameProps = {
  completion: ChallengeCompletion
  onResolved: (result: GambleResult, answer?: ChallengeAnswer) => void
  gambleType?: 'MORE_LESS' | 'ROULETTE' | null
  payload?: unknown
  onRouletteSpin?: (choice: 'RED' | 'BLACK') => Promise<{
    number: number
    color: 'RED' | 'BLACK' | 'GREEN'
    result: GambleResult
  }>
  onRouletteResolved?: (result: GambleResult) => void
}

export function GambleGame(props: GambleGameProps) {
  const { completion, onResolved, gambleType, payload, onRouletteSpin, onRouletteResolved } = props
  const [type] = useState(() => gambleType ?? randomGambleType())
  if (type === 'MORE_LESS') {
    return (
      <MoreLessGame
        completion={completion}
        onResolved={onResolved}
        initialQuestion={payload as ReturnType<typeof randomMoreLess>}
      />
    )
  }
  return (
    <RouletteGame
      completion={completion}
      onResolved={onResolved}
      onSpin={onRouletteSpin}
      onServerResolved={onRouletteResolved}
    />
  )
}
