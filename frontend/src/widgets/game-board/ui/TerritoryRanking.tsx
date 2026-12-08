import { useState, type CSSProperties } from 'react'
import { Icon } from '@iconify/react/offline'
import trophyIcon from '@iconify-icons/heroicons/trophy-solid'
import purgatoryIcon from '@iconify-icons/game-icons/angel-wings'
import type { Game } from '@/entities/game'
import { TeamAvatar, teamLabel } from '@/entities/team'
import './TerritoryRanking.css'

export function TerritoryRanking({ game, target }: { game: Game; target: number }) {
  const [hoveredLevel, setHoveredLevel] = useState<number | null>(null)
  const [pinnedLevel, setPinnedLevel] = useState<number | null>(null)
  const counts = game.teams.map(() => 0)
  for (const hex of game.hexes) {
    if (hex.status === 'ACTIVE' && hex.ownerTeamIndex !== null) counts[hex.ownerTeamIndex] += 1
  }

  const levels = Array.from({ length: target + 1 }, (_, index) => target - index)
  const teamsAtLevel = levels.map(() => [] as string[])
  const markers = game.teams.flatMap((team, index) => {
    if (team.status === 'ELIMINATED') return []
    const owned = counts[index]
    const row = target - Math.min(owned, target)
    const offset = teamsAtLevel[row].length
    const current = game.status === 'ACTIVE' && team.id === game.currentTeamId
    teamsAtLevel[row].push(`${teamLabel(team)}${current ? ' — teraz tura' : ''}`)
    return [{ team, row, offset, current }]
  })
  const expandedLevel = hoveredLevel ?? pinnedLevel

  return (
    <aside
      className="territory-race"
      aria-label={`Wyścig po puchar. Próg zwycięstwa: ${target} pól`}
      style={{ '--race-rows': target + 1, '--race-teams': game.teams.length } as CSSProperties}
    >
      <ol className="territory-race__levels" reversed start={target}>
        {levels.map((level, row) => {
          const teams = teamsAtLevel[row]
          const fieldLabel = level === 0 ? 'Czyściec · 0 pól' : `Liczba pól: ${level}`
          const label = teams.length ? `${fieldLabel} · ${teams.join(', ')}` : fieldLabel
          const expanded = level === expandedLevel
          return (
            <li key={level} aria-label={label} title={level === target || teams.length ? label : undefined}>
              <span className="territory-race__hex" aria-hidden="true">
                {level === target ? (
                  <Icon icon={trophyIcon} />
                ) : level === 0 ? (
                  <Icon icon={purgatoryIcon} />
                ) : (
                  <span>{level}</span>
                )}
              </span>
              {teams.length > 1 && (
                <button
                  className="territory-race__stack"
                  type="button"
                  style={{ '--stack-size': teams.length, '--expanded': Number(expanded) } as CSSProperties}
                  aria-label={label}
                  aria-expanded={expanded}
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') setHoveredLevel(level)
                  }}
                  onPointerLeave={() => setHoveredLevel(null)}
                  onClick={() => setPinnedLevel((current) => (current === level ? null : level))}
                  onBlur={() => setPinnedLevel(null)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      setHoveredLevel(null)
                      setPinnedLevel(null)
                    }
                  }}
                />
              )}
            </li>
          )
        })}
      </ol>
      <div className="territory-race__markers" aria-hidden="true">
        {markers.map(({ team, row, offset, current }) => (
          <span
            key={team.id ?? team.turnOrder}
            className="territory-race__marker"
            data-lead={offset === 0 || undefined}
            data-current={current || undefined}
            style={
              {
                '--row': row,
                '--indent': row % 2 === 0 ? 1 : 0,
                '--offset': offset,
                '--direction': row < target / 2 ? -1 : 1,
                '--expanded': Number(levels[row] === expandedLevel),
                backgroundColor: team.color,
                zIndex: (levels[row] === expandedLevel ? game.teams.length : 0) - offset,
              } as CSSProperties
            }
          >
            <TeamAvatar
              slug={team.avatar.split(':').at(-1) ?? team.avatar}
              color="var(--color-border)"
              className="territory-race__avatar"
            />
          </span>
        ))}
      </div>
    </aside>
  )
}
