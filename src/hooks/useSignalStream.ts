// Listens to GET /stream while mounted and collects the events it pushes, newest
// first. No Last-Event-ID on the first connection, so it starts at "now"; the feed
// supplies what came before. EventSource reconnects by itself and sends the last id,
// so a dropped connection resumes without gaps (contract, /stream RESUME).
import { useEffect, useState } from 'react'
import { API_BASE } from '@/lib/api/client'
import type { SignalEvent, SignalKind } from '@/lib/api/types'

export type StreamStatus = 'off' | 'connecting' | 'live' | 'reconnecting' | 'closed'

const KINDS: SignalKind[] = ['transition', 'collapse_entry', 'collapse_exit']

/** Off while `enabled` is false, or where EventSource does not exist. */
export function useSignalStream(enabled = true): { status: StreamStatus; events: SignalEvent[] } {
  const supported = typeof EventSource !== 'undefined'
  const [status, setStatus] = useState<StreamStatus>('connecting')
  const [events, setEvents] = useState<SignalEvent[]>([])

  useEffect(() => {
    if (!enabled || !supported) return
    const source = new EventSource(`${API_BASE}/stream`)
    source.onopen = () => setStatus('live')
    // CONNECTING means the browser is retrying; CLOSED means it gave up (e.g. 429).
    source.onerror = () => setStatus(source.readyState === EventSource.CLOSED ? 'closed' : 'reconnecting')
    const onEvent = (msg: MessageEvent<string>) => {
      let ev: SignalEvent
      try {
        ev = JSON.parse(msg.data) as SignalEvent
      } catch {
        return
      }
      // A resume can replay an event already held; ids are stable, so drop repeats.
      setEvents((prev) => (prev.some((p) => p.id === ev.id) ? prev : [ev, ...prev]))
    }
    for (const k of KINDS) source.addEventListener(k, onEvent)
    return () => source.close()
  }, [enabled, supported])

  return { status: enabled && supported ? status : 'off', events }
}
