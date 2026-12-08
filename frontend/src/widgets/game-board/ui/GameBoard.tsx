import { Toast } from '@/shared/ui/toast'
import { TeamAvatar, teamLabel } from '@/entities/team'
import { useEffect, useEffectEvent, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Icon } from '@iconify/react/offline'
import fireIcon from '@iconify-icons/heroicons/fire-solid'
import moveIcon from '@iconify-icons/heroicons/bolt-solid'
import resurrectionIcon from '@iconify-icons/game-icons/angel-wings'
import turnArrowIcon from '@iconify-icons/heroicons/arrow-right'
import type { ChallengeType } from '@/entities/challenge'
import type { Game, Hex } from '@/entities/game'
import { areAdjacent, hexKey } from '@/entities/hex'
import {
  getPendingChallenge,
  ChallengeModal,
  resolveChallenge,
  spinRoulette,
  startChallenge,
  type ChallengeData,
  type ChallengeAnswer,
} from '@/features/play-challenge'
import { nextPlayer } from '@/features/end-turn'
import { createDuel, getCurrentDuel, type Duel } from '@/features/duel-control'
import { HexActionPanel } from '@/features/select-hex-action'
import { DuelGameScreen } from '@/widgets/duel-screen'
import { getBoardTurn } from '../model/getBoardTurn'
import { PurgatoryPanel } from './PurgatoryPanel'
import { HexMap } from './HexMap'
import './GameBoard.css'

export function GameBoard({ map, onGameUpdated }: { map: Game; onGameUpdated: (game: Game) => void }) {
  const [isMapEntering, setIsMapEntering] = useState(true)
  const [selectedHex, setSelectedHex] = useState<string | null>(null)
  const [challengeTarget, setChallengeTarget] = useState<{
    hex: Hex
    mode: 'NEUTRAL' | 'DUEL'
    type: ChallengeType
    data?: ChallengeData
  } | null>(null)
  const [mapVerdict, setMapVerdict] = useState<'WIN' | 'LOSS' | null>(null)
  const [isTurnChanging, setIsTurnChanging] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [turnEndModal, setTurnEndModal] = useState<'BASE_REQUIRED' | 'BONUS_CONFIRM' | null>(null)
  const [localDuel, setActiveDuel] = useState<Duel | null>(null)
  const [dismissedDuelId, setDismissedDuelId] = useState<string | null>(null)
  const duelRecovery = useQuery({
    queryKey: ['duel-recovery', map.gameId],
    queryFn: () => getCurrentDuel(map.gameId!),
    enabled: !!map.gameId && map.status === 'ACTIVE',
    retry: 2,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
    gcTime: 0,
  })
  const activeDuel =
    localDuel ?? (duelRecovery.data?.id !== dismissedDuelId ? (duelRecovery.data ?? null) : null)
  const restorePending = useEffectEvent((pending: { hexId: string; challenge: ChallengeData } | null) => {
    const hex = pending && map.hexes.find((item) => item.id === pending.hexId)
    if (pending && hex)
      setChallengeTarget({ hex, mode: 'NEUTRAL', type: pending.challenge.type, data: pending.challenge })
  })
  const nextTurnMutation = useMutation({ mutationFn: nextPlayer })
  const duelMutation = useMutation({
    mutationFn: ({ gameId, hexId }: { gameId: string; hexId: string }) => createDuel(gameId, hexId),
  })
  const challengeMutation = useMutation({
    mutationFn: ({ gameId, hexId, type }: { gameId: string; hexId: string; type: ChallengeType }) =>
      startChallenge(gameId, hexId, type),
  })
  const resolveChallengeMutation = useMutation({
    mutationFn: ({
      gameId,
      hexId,
      type,
      answer,
    }: {
      gameId: string
      hexId: string
      type: ChallengeType
      answer: ChallengeAnswer & { challengeId: string }
    }) => resolveChallenge(gameId, hexId, type, answer),
  })
  const rouletteMutation = useMutation({
    mutationFn: ({
      gameId,
      hexId,
      choice,
      challengeId,
    }: {
      challengeId: string
      gameId: string
      hexId: string
      choice: 'RED' | 'BLACK'
    }) => spinRoulette(gameId, hexId, choice, challengeId),
  })
  useEffect(() => {
    const timeout = window.setTimeout(() => setIsMapEntering(false), 1750)
    return () => window.clearTimeout(timeout)
  }, [])
  useEffect(() => {
    if (!map.gameId) return

    let cancelled = false
    void getPendingChallenge(map.gameId)
      .then((pending) => {
        if (!cancelled) restorePending(pending)
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setActionError(error instanceof Error ? error.message : 'Nie udało się wznowić wyzwania.')
      })
    return () => {
      cancelled = true
    }
  }, [map.gameId])
  const { activeTeam, activeTeamIndex, actionCount } = getBoardTurn(map)
  const busy =
    isTurnChanging ||
    duelMutation.isPending ||
    challengeMutation.isPending ||
    !!activeDuel ||
    !!challengeTarget
  const selected = map.hexes.find((hex) => hexKey(hex) === selectedHex)
  const neutralTarget =
    selected?.status === 'ACTIVE' &&
    selected.ownerTeamIndex === null &&
    actionCount > 0 &&
    map.hexes.some((hex) => hex.ownerTeamIndex === activeTeamIndex && areAdjacent(hex, selected))
      ? selected
      : undefined
  const streak = activeTeam.streak ?? 0
  const streakTarget = map.streakToBonus ?? 3

  function beginChallenge(type: ChallengeType) {
    if (busy || !map.gameId || !neutralTarget?.id) return
    setActionError(null)
    void challengeMutation
      .mutateAsync({ gameId: map.gameId, hexId: neutralTarget.id, type })
      .then((data) => setChallengeTarget({ hex: neutralTarget, mode: 'NEUTRAL', type, data }))
      .catch((error: unknown) =>
        setActionError(error instanceof Error ? error.message : 'Nie udało się rozpocząć wyzwania.'),
      )
  }

  function requestNextTurn() {
    if (!map.baseMoveUsed) {
      setTurnEndModal('BASE_REQUIRED')
      return
    }
    if ((activeTeam.bonusMoves ?? 0) > 0) {
      setTurnEndModal('BONUS_CONFIRM')
      return
    }
    advanceTurn()
  }

  function advanceTurn() {
    if (isTurnChanging || !map.gameId) return
    setTurnEndModal(null)
    setIsTurnChanging(true)
    setActionError(null)
    setSelectedHex(null)
    window.setTimeout(() => {
      void nextTurnMutation
        .mutateAsync({ gameId: map.gameId!, currentTeamId: map.currentTeamId! })
        .then(onGameUpdated)
        .catch((error) => {
          setActionError(error instanceof Error ? error.message : 'Nie udało się zakończyć tury.')
        })
        .finally(() => window.setTimeout(() => setIsTurnChanging(false), 280))
    }, 160)
  }

  return (
    <main className="board-screen board-screen--controls">
      <HexMap
        game={map}
        selectedHex={selectedHex}
        isEntering={isMapEntering}
        onSelect={(hex, mode) => {
          if (busy) return
          const key = hexKey(hex)
          setSelectedHex((current) => (mode && !(mode === 'NEUTRAL' && current === key) ? key : null))
          if (mode === 'DUEL' && map.gameId && hex.id) {
            setActionError(null)
            void duelMutation
              .mutateAsync({ gameId: map.gameId, hexId: hex.id })
              .then(setActiveDuel)
              .catch(async (error) => {
                const existingDuel = await getCurrentDuel(map.gameId!).catch(() => null)
                if (existingDuel) {
                  setActiveDuel(existingDuel)
                  return
                }
                setActionError(error instanceof Error ? error.message : 'Nie udało się rozpocząć pojedynku.')
              })
            return
          }
          if (mode === 'NEUTRAL') {
            setMapVerdict(null)
          }
        }}
      />
      <aside className="board-controls" aria-label="Sterowanie turą">
        <HexActionPanel
          target={neutralTarget}
          disabled={busy || !map.gameId}
          pendingType={challengeMutation.isPending ? challengeMutation.variables?.type : undefined}
          onChallenge={beginChallenge}
        />
        <div className="board-controls__counter">
          <h2>Dostępne ruchy</h2>
          <div
            className="board-controls__icons"
            role="img"
            aria-label={`${actionCount} z 3 dostępnych ruchów`}
          >
            {[0, 1, 2].map((slot) => (
              <Icon
                key={slot}
                icon={moveIcon}
                aria-hidden="true"
                style={{ color: slot < actionCount ? activeTeam.color : undefined }}
              />
            ))}
          </div>
        </div>
        <div className="board-controls__counter">
          <h2>Seria</h2>
          <div
            className="board-controls__icons"
            role="img"
            aria-label={`${streak} z ${streakTarget} zwycięstw w serii`}
          >
            {Array.from({ length: streakTarget <= 6 ? streakTarget : 1 }, (_, slot) => (
              <Icon
                key={slot}
                icon={fireIcon}
                aria-hidden="true"
                style={{ color: slot < streak ? activeTeam.color : undefined }}
              />
            ))}
            {streakTarget > 6 && (
              <span aria-hidden="true">
                {streak}/{streakTarget}
              </span>
            )}
          </div>
        </div>
        <div className="board-controls__footer">
          <div className="board-controls__order" role="list" aria-label="Kolejność tur">
            {[...map.teams]
              .sort((a, b) => a.turnOrder - b.turnOrder)
              .map((team) => (
                <span
                  key={team.id ?? team.turnOrder}
                  className="board-controls__team"
                  role="listitem"
                  aria-label={teamLabel(team)}
                  aria-current={team === activeTeam ? 'step' : undefined}
                  title={teamLabel(team)}
                  style={{ backgroundColor: team.color }}
                >
                  <TeamAvatar
                    slug={team.avatar.replace('game-icons:', '')}
                    color="var(--color-border)"
                    className="board-controls__team-avatar"
                  />
                </span>
              ))}
          </div>
          <PurgatoryPanel key={map.currentTeamId} game={map} onGameUpdated={onGameUpdated}>
            {({ canAttempt, busy: resurrectionBusy, begin }) => (
              <button
                type="button"
                className="turn-end"
                style={{ backgroundColor: activeTeam.color }}
                disabled={busy || resurrectionBusy || map.status === 'FINISHED'}
                onClick={canAttempt ? begin : requestNextTurn}
                title={
                  canAttempt
                    ? map.resurrectionPending
                      ? 'Wznów próbę powrotu'
                      : 'Próba powrotu'
                    : 'Następny gracz'
                }
                aria-label={
                  canAttempt
                    ? `${map.resurrectionPending ? 'Wznów próbę powrotu' : 'Próba powrotu'}: ${teamLabel(activeTeam)}`
                    : `Następny gracz: zakończ turę drużyny ${teamLabel(activeTeam)}`
                }
              >
                <Icon icon={canAttempt ? resurrectionIcon : turnArrowIcon} aria-hidden="true" />
              </button>
            )}
          </PurgatoryPanel>
        </div>
      </aside>
      {turnEndModal && (
        <div className="turn-modal-overlay" role="presentation">
          <section
            className="turn-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="turn-modal-message"
          >
            <strong id="turn-modal-message">
              {turnEndModal === 'BASE_REQUIRED'
                ? 'Musisz najpierw wykonać swój podstawowy ruch.'
                : 'Masz jeszcze dodatkowe ruchy do wykorzystania. Czy na pewno chcesz zakończyć turę?'}
            </strong>
            <div className="turn-modal-actions">
              {turnEndModal === 'BASE_REQUIRED' ? (
                <button type="button" autoFocus onClick={() => setTurnEndModal(null)}>
                  OK
                </button>
              ) : (
                <>
                  <button type="button" autoFocus onClick={() => setTurnEndModal(null)}>
                    Nie
                  </button>
                  <button type="button" className="turn-modal-confirm" onClick={advanceTurn}>
                    Tak
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {duelRecovery.isError && !activeDuel && (
        <div className="board-action-error" role="alert">
          Nie udało się sprawdzić trwającego pojedynku.
          <button
            type="button"
            disabled={duelRecovery.isFetching}
            onClick={() => void duelRecovery.refetch()}
          >
            Ponów wczytywanie pojedynku
          </button>
        </div>
      )}
      {actionError && (
        <div className="board-action-error" role="alert">
          {actionError}
        </div>
      )}
      {mapVerdict && (
        <Toast
          message={mapVerdict === 'WIN' ? 'Pole przejęte!' : 'Pole nie zostało przejęte.'}
          tone={mapVerdict === 'WIN' ? 'success' : 'error'}
          onDismiss={() => setMapVerdict(null)}
        />
      )}
      {challengeTarget && (
        <ChallengeModal
          mode={challengeTarget.mode}
          initialType={challengeTarget.type}
          challengeData={challengeTarget.data}
          onClose={() => setChallengeTarget(null)}
          onResolve={async (answer) => {
            if (!map.gameId || !challengeTarget.hex.id) throw new Error('Brak identyfikatora gry lub heksa.')
            const updated = await resolveChallengeMutation.mutateAsync({
              gameId: map.gameId,
              hexId: challengeTarget.hex.id,
              type: challengeTarget.type,
              answer: { ...answer, challengeId: challengeTarget.data!.challengeId },
            })
            onGameUpdated(updated.game)
            return updated.result
          }}
          onRouletteSpin={async (choice) => {
            if (!map.gameId || !challengeTarget.hex.id) throw new Error('Brak identyfikatora gry lub heksa.')
            const outcome = await rouletteMutation.mutateAsync({
              gameId: map.gameId,
              hexId: challengeTarget.hex.id,
              choice,
              challengeId: challengeTarget.data!.challengeId,
            })
            onGameUpdated(outcome.game)
            return { number: outcome.number, color: outcome.color, result: outcome.result }
          }}
          onReturn={(verdict) => {
            setChallengeTarget(null)
            setSelectedHex(null)
            setMapVerdict(verdict)
          }}
        />
      )}
      {activeDuel && (
        <DuelGameScreen
          initialDuel={activeDuel}
          onGameUpdated={onGameUpdated}
          onReturn={() => {
            setDismissedDuelId(activeDuel.id)
            setActiveDuel(null)
            setSelectedHex(null)
          }}
        />
      )}
    </main>
  )
}
