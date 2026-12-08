import { useId, useLayoutEffect, useRef } from 'react'
import { Icon } from '@iconify/react/offline'
import closeIcon from '@iconify-icons/heroicons/x-mark'
import type { FinalTeamStatistics, GameTeam } from '@/entities/game'
import { TeamAvatar, teamLabel } from '@/entities/team'
import './GameStatistics.css'

const metrics = [
  { field: 'duelWins', label: 'Najwięcej wygranych pojedynków' },
  { field: 'capturedHexes', label: 'Najwięcej zdobytych pól' },
  { field: 'longestStreak', label: 'Najdłuższa seria' },
] as const

function TeamIcon({ team, color = team.color }: { team: GameTeam; color?: string }) {
  const label = teamLabel(team)
  return (
    <span role="img" aria-label={label} title={label}>
      <TeamAvatar slug={team.avatar.replace('game-icons:', '')} color={color} />
    </span>
  )
}

export function GameStatistics({
  teams,
  statistics,
  onClose,
}: {
  teams: GameTeam[]
  statistics: FinalTeamStatistics[]
  onClose(): void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const standings = statistics.flatMap((entry) => {
    const team = teams.find((candidate) => candidate.id === entry.teamId)
    return team ? [{ ...entry, team }] : []
  })
  const remaining = standings.filter((entry) => entry.place > 3)

  return (
    <dialog
      className="game-statistics"
      ref={dialog}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="game-statistics__heading">
        <h1 id={heading}>Podsumowanie gry</h1>
        <button
          type="button"
          className="game-statistics__close"
          aria-label="Zamknij podsumowanie"
          autoFocus
          onClick={onClose}
        >
          <Icon icon={closeIcon} width={24} height={24} aria-hidden="true" />
        </button>
      </header>
      <div className="game-statistics__layout">
        <div className="game-statistics__standings">
          <ol className="game-statistics__podium" aria-label="Podium">
            {[1, 2, 3].map((place) => {
              const placed = standings.filter((entry) => entry.place === place)
              return placed.length ? (
                <li key={place} className={`game-statistics__place game-statistics__place--${place}`}>
                  <div className="game-statistics__medalists">
                    {placed.map(({ team, teamId }) => (
                      <TeamIcon key={teamId} team={team} />
                    ))}
                  </div>
                  <div className="game-statistics__step" aria-label={`Miejsce ${place}`}>
                    {place}
                  </div>
                </li>
              ) : null
            })}
          </ol>
          {remaining.length > 0 && (
            <section className="game-statistics__remaining">
              <h2>Pozostałe miejsca</h2>
              <ul>
                {remaining.map(({ team, teamId, place }) => (
                  <li key={teamId}>
                    <TeamIcon team={team} />
                    <span aria-label={`Miejsce ${place}`}>{place}.</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="game-statistics__details">
          {metrics.map(({ field, label }) => {
            const scored = standings
              .filter((entry) => entry[field] > 0)
              .sort((a, b) => b[field] - a[field] || a.team.turnOrder - b.team.turnOrder)
            if (!scored.length) return null
            return (
              <section key={field}>
                <h2>{label}</h2>
                <ol className="game-statistics__chart" aria-label={label}>
                  {scored.map((entry) => (
                    <li
                      key={entry.teamId}
                      className="game-statistics__segment"
                      style={{ flexGrow: entry[field], backgroundColor: entry.team.color }}
                    >
                      <TeamIcon team={entry.team} color="var(--color-border)" />
                      <span>{entry[field]}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )
          })}
        </div>
      </div>
    </dialog>
  )
}
