import type { ChallengeAnswer } from '../api/challengeApi'
import { useState } from 'react'
import { randomGambleType, randomMoreLess } from '../model/gambleData'
import { MoreLessGame } from './MoreLessGame'
import { RouletteGame } from './RouletteGame'
import './GambleGame.css'

type GambleResult = 'WIN' | 'LOSS'

type GambleGameProps = {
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
  const { onResolved, gambleType, payload, onRouletteSpin, onRouletteResolved } = props
  const [type] = useState(() => gambleType ?? randomGambleType())
  if (type === 'MORE_LESS') {
    return (
      <MoreLessGame onResolved={onResolved} initialQuestion={payload as ReturnType<typeof randomMoreLess>} />
    )
  }
  return (
    <RouletteGame onResolved={onResolved} onSpin={onRouletteSpin} onServerResolved={onRouletteResolved} />
  )
}
