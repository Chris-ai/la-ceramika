import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Icon } from '@iconify/react/offline'
import rematchIcon from '@iconify-icons/heroicons/arrow-path'
import neutralIcon from '@iconify-icons/heroicons/no-symbol'
import type { Game } from '@/entities/game'
import { TeamAvatar, teamLabel } from '@/entities/team'
import { apiRequest, jsonRequest } from '@/shared/api/apiClient'
import './HostHexActions.css'

type CorrectionOptions = { duelId: string | null; teamIds: string[]; canNeutralize: boolean }
type Correction =
  | { action: 'NEUTRALIZE'; ownerTeamId: string }
  | { action: 'REMATCH'; duelId: string }
  | { action: 'AWARD'; duelId: string; winnerTeamId: string }

export function HostHexActions({
  game,
  gameId,
  hexId,
  ownerTeamId,
  anchor,
  onClose,
  onCorrected,
}: {
  game: Game
  gameId: string
  hexId: string
  ownerTeamId: string
  anchor: SVGGElement
  onClose(): void
  onCorrected(game: Game): void
}) {
  const menu = useRef<HTMLDivElement>(null)
  const path = `/games/${gameId}/hexes/${hexId}/correction`
  const options = useQuery({
    queryKey: ['hex-correction', gameId, hexId],
    queryFn: () => apiRequest<CorrectionOptions>(path),
    retry: false,
    gcTime: 0,
  })
  const correction = useMutation({
    mutationFn: (action: Correction) => apiRequest<Game>(path, jsonRequest('POST', action)),
    onSuccess: onCorrected,
  })

  useLayoutEffect(() => {
    const element = menu.current
    if (!element) return
    function place() {
      if (!element) return
      const bounds = anchor.getBoundingClientRect()
      const { offsetWidth: width, offsetHeight: height } = element
      const left = bounds.left + (bounds.width - width) / 2
      element.style.left = `${Math.max(8, Math.min(left, document.documentElement.clientWidth - width - 8))}px`
      element.style.top = `${Math.max(8, bounds.top - height - 8)}px`
    }
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !element?.contains(event.target) && !anchor.contains(event.target))
        onClose()
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
        anchor.focus()
      }
    }
    place()
    element.focus()
    const observer = new ResizeObserver(place)
    observer.observe(element)
    observer.observe(anchor)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', handleEscape)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [anchor, onClose])

  const { duelId, teamIds = [], canNeutralize } = options.data ?? {}
  const error = correction.error ?? options.error
  return createPortal(
    <div ref={menu} className="host-hex-actions" role="group" aria-label="Korekta pola" tabIndex={-1}>
      <div className="host-hex-actions__buttons">
        {duelId && (
          <button
            type="button"
            aria-label="Ponów pojedynek"
            title="Ponów pojedynek"
            disabled={correction.isPending}
            onClick={() => correction.mutate({ action: 'REMATCH', duelId })}
          >
            <Icon icon={rematchIcon} aria-hidden="true" />
          </button>
        )}
        {canNeutralize && (
          <button
            type="button"
            aria-label="Zmień na szare pole"
            title="Zmień na szare pole"
            disabled={correction.isPending}
            onClick={() => correction.mutate({ action: 'NEUTRALIZE', ownerTeamId })}
          >
            <Icon icon={neutralIcon} aria-hidden="true" />
          </button>
        )}
        {duelId &&
          teamIds.map((teamId) => {
            const team = game.teams.find((candidate) => candidate.id === teamId)
            if (!team) return null
            const label = `Przyznaj pole: ${teamLabel(team)}`
            return (
              <button
                type="button"
                key={teamId}
                aria-label={label}
                title={label}
                disabled={correction.isPending}
                onClick={() => correction.mutate({ action: 'AWARD', duelId, winnerTeamId: teamId })}
              >
                <TeamAvatar slug={team.avatar.replace('game-icons:', '')} color={team.color} />
              </button>
            )
          })}
      </div>
      {options.isPending && <span role="status">Wczytywanie…</span>}
      {options.data && !duelId && !canNeutralize && <span>Brak dostępnych korekt.</span>}
      {error && <span role="alert">{error.message}</span>}
    </div>,
    document.body,
  )
}
