import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createDuelTransport, type DuelSnapshot } from '@/features/duel-control'
import { Button } from '@/shared/ui/button'
import { DuelView } from './DuelView'
import './DuelScreen.css'

export function DuelHostPanel({ gameId, children }: { gameId: string; children: ReactNode }) {
  const panel = useRef<HTMLElement>(null)
  const [snapshot, setSnapshot] = useState<DuelSnapshot | null>(null)
  const transport = useMemo(() => createDuelTransport(gameId), [gameId])
  const phase = snapshot?.phase
  useEffect(() => {
    const unsubscribe = transport.subscribe((message) => {
      if (message.kind === 'SNAPSHOT') setSnapshot(message.snapshot)
    })
    transport.requestSnapshot()
    const reconnect = window.setInterval(() => transport.requestSnapshot(), 2000)
    return () => {
      window.clearInterval(reconnect)
      unsubscribe()
      transport.close()
    }
  }, [transport])
  useEffect(() => {
    if (phase !== 'INTRO' && phase !== 'ACTIVE') return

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
        if (start && getComputedStyle(start).visibility === 'visible') transport.command('START')
        return
      }

      transport.command(key === 'p' ? 'PASS' : 'SWITCH')
    }

    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [phase, transport])
  if (!snapshot?.duel || snapshot.phase === 'IDLE') return children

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
                onClick={() => transport.command('START')}
              >
                START
                <kbd aria-hidden="true">Enter</kbd>
              </Button>
            )}
            {phase === 'ACTIVE' && (
              <>
                <Button variant="keyboard" aria-keyshortcuts="P" onClick={() => transport.command('PASS')}>
                  PASS −3 s<kbd aria-hidden="true">P</kbd>
                </Button>
                <Button
                  variant="keyboard"
                  className="duel-change"
                  aria-keyshortcuts="Enter"
                  onClick={() => transport.command('SWITCH')}
                >
                  ZMIANA
                  <kbd aria-hidden="true">Enter</kbd>
                </Button>
              </>
            )}
            {phase === 'RESULT' && (
              <Button variant="primary" onClick={() => transport.command('RETURN')}>
                WRÓĆ DO MAPY
              </Button>
            )}
          </>
        }
      />
    </main>
  )
}
