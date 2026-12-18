import { apiUrl } from '@/shared/api/apiClient'
import type { DuelCommand, DuelSnapshot } from './duelChannel'

type LiveMessage =
  | { kind: 'SNAPSHOT'; snapshot: DuelSnapshot }
  | { kind: 'REQUEST_SNAPSHOT' }
  | { kind: 'COMMAND'; command: DuelCommand; duelId: string }
  | { kind: 'SCREEN_DISCONNECTED' }
  | { kind: 'CONNECTION'; connected: boolean }

export function createLiveDuelTransport(gameId: string, role: 'screen' | 'host') {
  const url = new URL(apiUrl(`/games/${encodeURIComponent(gameId)}/duel/live/${role}`), window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'

  const listeners = new Set<(message: LiveMessage) => void>()
  let connection: WebSocket | null = null
  let reconnect: number | undefined

  function notify(message: LiveMessage) {
    listeners.forEach((listener) => listener(message))
  }

  function send(message: LiveMessage) {
    if (connection?.readyState === WebSocket.OPEN) connection.send(JSON.stringify(message))
  }

  function connect() {
    const socket = new WebSocket(url)
    connection = socket
    socket.onopen = () => {
      if (connection !== socket) return
      notify({ kind: 'CONNECTION', connected: true })
      if (role === 'host') send({ kind: 'REQUEST_SNAPSHOT' })
    }
    socket.onmessage = (event: MessageEvent<string>) => {
      if (connection === socket) notify(JSON.parse(event.data) as LiveMessage)
    }
    socket.onclose = () => {
      if (connection !== socket) return
      connection = null
      notify({ kind: 'CONNECTION', connected: false })
      reconnect = window.setTimeout(connect, 500)
    }
  }

  return {
    publish: (snapshot: DuelSnapshot) => send({ kind: 'SNAPSHOT', snapshot }),
    command: (command: DuelCommand, duelId: string) => send({ kind: 'COMMAND', command, duelId }),
    subscribe(listener: (message: LiveMessage) => void) {
      listeners.add(listener)
      if (!connection && listeners.size === 1) connect()
      return () => {
        listeners.delete(listener)
      }
    },
    close() {
      window.clearTimeout(reconnect)
      const socket = connection
      connection = null
      socket?.close()
    },
  }
}
