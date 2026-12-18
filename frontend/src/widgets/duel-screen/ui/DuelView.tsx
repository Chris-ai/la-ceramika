import { teamLabel } from '@/entities/team'
import type { CSSProperties, ReactNode } from 'react'
import type { DuelSnapshot } from '@/features/duel-control'
import { DuelImage } from './DuelImage'

const timer = (milliseconds: number) => {
  const tenths = Math.max(0, Math.ceil(milliseconds / 100))
  const minutes = Math.floor(tenths / 600)
  const seconds = Math.floor((tenths % 600) / 10)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths % 10}`
}

function TeamMark({ avatar, color }: { avatar: string; color: string }) {
  const slug = avatar.replace('game-icons:', '')
  return (
    <span
      className="duel-team-mark"
      role="img"
      aria-label={teamLabel({ avatar, color })}
      style={{ backgroundColor: color, maskImage: `url('/team-icons/${slug}.svg')` }}
    />
  )
}

function DuelClock({
  team,
  milliseconds,
  active,
  side,
}: {
  team: NonNullable<DuelSnapshot['duel']>['attacker']
  milliseconds: number
  active: boolean
  side: 'attacker' | 'defender'
}) {
  const formatted = timer(milliseconds)
  return (
    <div
      className={`duel-side duel-side--${side} ${active ? 'duel-side--active' : ''}`}
      style={{ '--team': team.color } as CSSProperties}
    >
      <div className="duel-side__icon">
        <TeamMark {...team} />
      </div>
      <time className="duel-clock" aria-label={`${teamLabel(team)}, pozostało ${formatted}`}>
        {formatted}
      </time>
    </div>
  )
}

export function DuelView({
  snapshot,
  host = false,
  controls,
}: {
  snapshot: DuelSnapshot
  host?: boolean
  controls?: ReactNode
}) {
  const { duel, phase } = snapshot
  if (!duel) return null
  const winner = duel.attacker.id === snapshot.winnerTeamId ? duel.attacker : duel.defender
  return (
    <section className={phase === 'INTRO' ? 'duel-stage duel-stage--intro' : 'duel-stage'}>
      <div className="duel-play">
        {phase === 'INTRO' && (
          <div className="duel-intro">
            <h1>{duel.category}</h1>
          </div>
        )}
        {phase === 'ACTIVE' && (
          <div className={`duel-list-prompt ${duel.type === 'IDENTIFY' ? 'duel-identify-prompt' : ''}`}>
            {duel.type === 'IDENTIFY' && duel.prompt ? (
              <>
                {duel.prompt.imageUrl ? (
                  <div className="duel-prompt-image">
                    <DuelImage
                      key={duel.prompt.imageUrl}
                      src={duel.prompt.imageUrl}
                      logo={duel.prompt.attribution === 'Logo by Brandfetch'}
                    />
                  </div>
                ) : (
                  <h1>{duel.prompt.text}</h1>
                )}
                {duel.prompt.attribution && (
                  <small className="duel-identify-prompt__credit">
                    {typeof duel.prompt.attribution === 'string' ? (
                      duel.prompt.attribution
                    ) : (
                      <>
                        Zdjęcie:{' '}
                        <a href={duel.prompt.attribution.authorUrl} target="_blank" rel="noreferrer">
                          {duel.prompt.attribution.author}
                        </a>{' '}
                        /{' '}
                        <a href={duel.prompt.attribution.sourceUrl} target="_blank" rel="noreferrer">
                          {duel.prompt.attribution.source}
                        </a>
                      </>
                    )}
                  </small>
                )}
              </>
            ) : (
              <>
                <span>Podaj przykład</span>
                <h1>{duel.category}</h1>
              </>
            )}
            {host && duel.prompt?.answer && (
              <span className="duel-identify-prompt__answer">
                {duel.type === 'LIST' ? 'Odpowiedzi: ' : 'Odpowiedź: '}{duel.prompt.answer}
              </span>
            )}
          </div>
        )}
        {phase === 'RESULT' && (
          <div className="duel-result">
            <span>Zwycięża</span>
            <span role="img" aria-label={`Zwycięska drużyna: ${teamLabel(winner)}`}>
              <TeamMark {...winner} />
            </span>
          </div>
        )}
        <div className={`duel-scoreboard ${phase === 'RESULT' ? 'duel-scoreboard--result' : ''}`}>
          {phase !== 'RESULT' && (
            <DuelClock
              team={duel.attacker}
              milliseconds={snapshot.attackerMs}
              active={phase === 'ACTIVE' && snapshot.activeTeamId === duel.attacker.id}
              side="attacker"
            />
          )}
          {controls && (
            <div className="duel-controls" role="group" aria-label="Sterowanie hosta">
              {controls}
            </div>
          )}
          {phase !== 'RESULT' && (
            <DuelClock
              team={duel.defender}
              milliseconds={snapshot.defenderMs}
              active={phase === 'ACTIVE' && snapshot.activeTeamId === duel.defender.id}
              side="defender"
            />
          )}
        </div>
      </div>
    </section>
  )
}
