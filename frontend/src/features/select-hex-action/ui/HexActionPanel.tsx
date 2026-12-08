import { Icon } from '@iconify/react/offline'
import { challengeOptions, type ChallengeType } from '@/entities/challenge'
import type { Hex } from '@/entities/game'
import { LoadingSpinner } from '@/shared/ui/loading-spinner'

const options = [challengeOptions[0], challengeOptions[2], challengeOptions[1]]

export function HexActionPanel({
  target,
  pendingType,
  disabled,
  onChallenge,
}: {
  target: Hex | undefined
  pendingType: ChallengeType | undefined
  disabled: boolean
  onChallenge: (type: ChallengeType) => void
}) {
  return (
    <div className="hex-action-panel" aria-label="Wyzwania wybranego pola" role="group">
      {options.map((option) => (
        <button
          type="button"
          key={option.type}
          disabled={
            disabled ||
            !target?.id ||
            (target.availableChallenges !== undefined && !target.availableChallenges.includes(option.type))
          }
          onClick={() => onChallenge(option.type)}
          style={{ backgroundColor: option.color }}
          title={option.label}
          aria-label={option.label}
        >
          {pendingType === option.type ? <LoadingSpinner /> : <Icon icon={option.icon} aria-hidden="true" />}
        </button>
      ))}
    </div>
  )
}
