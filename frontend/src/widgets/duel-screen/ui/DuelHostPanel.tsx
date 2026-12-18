import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createLiveDuelTransport, type DuelSnapshot } from '@/features/duel-control'
import { Button } from '@/shared/ui/button'
import { DuelView } from './DuelView'
import './DuelScreen.css'

export function DuelHostPanel({ gameId, children }: { gameId: string; children: ReactNode }) {
  const panel = useRef<HTMLElement>(null)
  const [snapshot, setSnapshot] = useState<DuelSnapshot | null>(null)
  const [connected, setConnected] = useState(false)
  const transport = useMemo(() => createLiveDuelTransport(gameId, 'host'), [gameId])
  const phase = snapshot?.phase
  const duelId = snapshot?.duel?.id
  useEffect(() => {
    const unsubscribe = transport.subscribe((message) => {
      if (message.kind === 'SNAPSHOT') setSnapshot(message.snapshot)
      if (message.kind === 'CONNECTION') setConnected(message.connected)
      if (message.kind === 'SCREEN_DISCONNECTED') setSnapshot(null)
    })
    return () => {
      unsubscribe()
      transport.close()
    }
  }, [transport])
  useEffect(() => {
    if (!duelId || !connected || (phase !== 'INTRO' && phase !== 'ACTIVE')) return
    const currentDuelId = duelId

    function handleShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey)
        return
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest('input, textarea, select, a, button:not([aria-keyshortcuts])'))
      )
        return

      const key = event.key.toLowerCase()
      if (key !== 'enter' && (key !== 'p' || phase !== 'ACTIVE')) return
      event.preventDefault()
      if (event.repeat) return

      if (phase === 'INTRO') {
        const start = panel.current?.querySelector<HTMLButtonElement>('.duel-start')
        if (start && getComputedStyle(start).visibility === 'visible') transport.command('START', currentDuelId)
        return
      }

      transport.command(key === 'p' ? 'PASS' : 'SWITCH', currentDuelId)
    }

    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [connected, duelId, phase, transport])
  if (!snapshot || !duelId || snapshot.phase === 'IDLE') return children

  return (
    <main ref={panel} className="duel-host-panel" aria-label="Pojedynek">
      <DuelView
        snapshot={snapshot}
        host
        controls={
          <>
            {phase === 'INTRO' && (
              <Button
                variant="primary"
                className="duel-start"
                aria-keyshortcuts="Enter"
                disabled={!connected}
                onClick={() => transport.command('START', duelId)}
              >
                START
                <kbd aria-hidden="true">Enter</kbd>
              </Button>
            )}
            {phase === 'ACTIVE' && (
              <>
                <Button variant="keyboard" aria-keyshortcuts="P" disabled={!connected} onClick={() => transport.command('PASS', duelId)}>
                  PASS −3 s<kbd aria-hidden="true">P</kbd>
                </Button>
                <Button
                  variant="keyboard"
                  className="duel-change"
                  aria-keyshortcuts="Enter"
                  disabled={!connected}
                  onClick={() => transport.command('SWITCH', duelId)}
                >
                  ZMIANA
                  <kbd aria-hidden="true">Enter</kbd>
                </Button>
              </>
            )}
            {phase === 'RESULT' && (
              <Button variant="primary" disabled={!connected} onClick={() => transport.command('RETURN', duelId)}>
                WRÓĆ DO MAPY
              </Button>
            )}
          </>
        }
      />
      {!connected && <p className="duel-error" role="status">Przywracanie połączenia z pojedynkiem…</p>}
    </main>
  )
}
