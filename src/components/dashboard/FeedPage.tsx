import { useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronRight } from 'lucide-react'
import { BandMark } from '@/components/landing/primitives'
import { API_BASE as API, API_MOCK, assetIdOf } from '@/lib/api/client'
import type { SignalEvent, SignalKind } from '@/lib/api/types'
import { formatUtc } from '@/lib/format'
import { Link } from '@/lib/router'
import { cn } from '@/lib/utils'
import { useKeelSignalFeed } from '@/hooks/useKeelApi'
import { useSignalStream, type StreamStatus } from '@/hooks/useSignalStream'
import { ApiError, DashboardShell, Flags, Notice, Section, TableSkeleton } from './Shell'

// The events of /feed.atom (the recent window), with /stream's live events added on
// top as they arrive. Both carry the same SignalEvent, shown as sent.

type KindFilter = 'all' | 'transition' | 'collapse'

const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'transition', label: 'Band changes' },
  { value: 'collapse', label: 'Collapses' },
]

const KIND_LABEL: Record<SignalKind, string> = {
  transition: 'Band change',
  collapse_entry: 'Entered collapse',
  collapse_exit: 'Left collapse',
}

const STATUS_COPY: Record<StreamStatus, string> = {
  off: 'Live updates off',
  connecting: 'Connecting to the stream',
  live: 'Live: new events appear here',
  reconnecting: 'Reconnecting to the stream',
  closed: 'Stream closed. Reload to try again',
}

export function FeedPage() {
  const feed = useKeelSignalFeed(!API_MOCK)
  const stream = useSignalStream(!API_MOCK)
  const [kind, setKind] = useState<KindFilter>('all')
  const [asset, setAsset] = useState('all')

  const feedEvents = feed.status === 'success' ? feed.data.body : null
  // Live events first, then the feed's window without any event the stream already sent.
  const events = useMemo(() => {
    if (feedEvents === null) return stream.events
    const live = new Set(stream.events.map((e) => e.id))
    return [...stream.events, ...feedEvents.filter((e) => !live.has(e.id))]
  }, [feedEvents, stream.events])
  const liveIds = useMemo(() => new Set(stream.events.map((e) => e.id)), [stream.events])

  const assets = useMemo(() => {
    const byId = new Map<string, string>()
    for (const e of events) byId.set(assetIdOf(e.asset), e.asset.code)
    return [...byId].sort((a, b) => a[1].localeCompare(b[1]))
  }, [events])

  const shown = events.filter(
    (e) =>
      (kind === 'all' || (kind === 'transition' ? e.kind === 'transition' : e.kind !== 'transition')) &&
      (asset === 'all' || assetIdOf(e.asset) === asset),
  )

  return (
    <DashboardShell>
      <Section className="pt-16">
        <h1 className="display max-w-[18ch] text-[clamp(34px,4.6vw,56px)]">Hear about a band change without polling.</h1>
        <p className="lede">
          Keel publishes an event when an asset moves into a different band, and when it enters or leaves a collapsed state. No registration and no stored user data.
        </p>
      </Section>

      <Section>
        {API_MOCK ? (
          <Notice title="The feed is not mocked.">Mock mode has no feed or stream. Run against the API to see events.</Notice>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <StreamBadge status={stream.status} />
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Event kind" className="inline-flex rounded-full border border-line bg-raised p-1">
                  {KIND_FILTERS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={kind === f.value}
                      onClick={() => setKind(f.value)}
                      className={cn(
                        // The pseudo-element takes the hit area to the group's 40px height, without overlapping a neighbour.
                        "relative h-8 rounded-full px-3.5 text-sm transition-colors duration-150 ease-out before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']",
                        kind === f.value ? 'bg-white/[0.08] text-ink' : 'text-soft hover:text-ink',
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <label className="sr-only" htmlFor="feed-asset">Asset</label>
                <select
                  id="feed-asset"
                  value={asset}
                  onChange={(e) => setAsset(e.target.value)}
                  className="h-10 rounded-full border border-line bg-raised px-3.5 text-sm text-soft hover:text-ink"
                >
                  <option value="all">All assets</option>
                  {assets.map(([id, code]) => (
                    <option key={id} value={id}>{code}</option>
                  ))}
                </select>
              </div>
            </div>

            {(feed.status === 'idle' || feed.status === 'loading') && <TableSkeleton rows={6} cols={5} />}
            {feed.status === 'error' && (
              <ApiError title="The feed could not be loaded." code={feed.error.code} message={feed.error.message} />
            )}
            {feed.status === 'success' && shown.length === 0 && (
              <Notice title={events.length === 0 ? 'No events in the last 7 days.' : 'No events match these filters.'}>
                {events.length === 0 ? 'New events appear here as the stream sends them.' : 'Choose another kind or asset.'}
              </Notice>
            )}
            {feed.status === 'success' && shown.length > 0 && <EventTable events={shown} liveIds={liveIds} />}

            {feed.status === 'success' && (
              <p className="mt-4 text-pretty text-[13px] text-faint">
                The feed keeps the newest 200 events or the last 7 days, whichever is fewer. Times are when the later reading's ledger closed. Every row carries its ledger and methodology version.
              </p>
            )}
          </>
        )}
      </Section>

      <Section>
        <h2 className="title text-[22px]">For machines</h2>
        <p className="mt-2 max-w-[62ch] text-pretty text-sm text-soft">The same events, for a feed reader, a script or an agent. Each carries the ledger and methodology version it was computed at.</p>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="rounded-lg border border-line bg-raised p-6">
            <div className="text-[13px] text-faint">Feed</div>
            <h3 className="title mt-1.5 text-[19px]">Atom feed</h3>
            <p className="mt-2 text-pretty text-sm text-soft">A standard feed reader or script can poll this. In a browser it shows as raw XML, which is expected: this page is the readable view.</p>
            <a href={`${API}/feed.atom`} className="mt-5 inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[15px] font-medium transition-colors duration-150 ease-out hover:bg-white/5 hover:no-underline">Open feed.atom</a>
          </div>
          <div className="rounded-lg border border-line bg-raised p-6">
            <div className="text-[13px] text-faint">Stream</div>
            <h3 className="title mt-1.5 text-[19px]">Server-Sent Events</h3>
            <p className="mt-2 text-pretty text-sm text-soft">Pushed as found. Reconnect with <code className="font-mono text-xs">Last-Event-ID</code> to resume. Five open streams per IP; this page uses one.</p>
            <a href={`${API}/stream`} className="mt-5 inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[15px] font-medium transition-colors duration-150 ease-out hover:bg-white/5 hover:no-underline">Open the stream</a>
          </div>
        </div>
      </Section>
    </DashboardShell>
  )
}

function StreamBadge({ status }: { status: StreamStatus }) {
  const tone = status === 'live' ? 'bg-band-low' : status === 'closed' || status === 'off' ? 'bg-faint' : 'bg-band-medium'
  return (
    <div role="status" className="inline-flex items-center gap-2 text-sm text-soft">
      <span aria-hidden="true" className={cn('size-2 rounded-full', tone)} />
      {STATUS_COPY[status]}
    </div>
  )
}

function EventTable({ events, liveIds }: { events: SignalEvent[]; liveIds: Set<string> }) {
  const reduce = useReducedMotion()
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-raised">
      <table className="w-full min-w-[760px] border-collapse text-sm">
        <thead>
          <tr className="text-left text-[13px] text-faint">
            <th className="px-4 py-3 font-normal">When</th>
            <th className="px-4 py-3 font-normal">Asset</th>
            <th className="px-4 py-3 font-normal">Event</th>
            <th className="px-4 py-3 text-right font-normal">Ledger</th>
            <th className="px-4 py-3 font-normal">Flags on the later reading</th>
          </tr>
        </thead>
        <tbody>
          {/* Only a live arrival animates: not the rows at load, and not rows a filter brings back. */}
          <AnimatePresence initial={false}>
            {events.map((e) => (
              <motion.tr
                key={e.id}
                initial={reduce || !liveIds.has(e.id) ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', duration: 0.3, bounce: 0 }}
                className="border-t border-line align-top"
              >
                <EventRow event={e} live={liveIds.has(e.id)} />
              </motion.tr>
            ))}
          </AnimatePresence>
        </tbody>
      </table>
    </div>
  )
}

function EventRow({ event: e, live }: { event: SignalEvent; live: boolean }) {
  const id = assetIdOf(e.asset)
  // DEC-031 point 4 states the 900 s target for transitions; an exit is sent when it qualifies.
  const delivery =
    e.emittedAt && e.kind === 'transition'
      ? Math.round((Date.parse(e.emittedAt) - Date.parse(e.later.ledgerClosedAt)) / 1000)
      : null
  return (
    <>
      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
        {formatUtc(e.later.ledgerClosedAt)}
        {live && (
          <div className="mt-0.5 text-xs text-band-low">
            live{delivery !== null && <span className="text-faint">, sent {delivery} s after the ledger</span>}
          </div>
        )}
      </td>
      <td className="px-4 py-3">
        <Link to={`/assets/${id}`} className="font-medium">{e.asset.code}</Link>
        {e.asset.issuer && <div className="mt-0.5 font-mono text-[11px] text-faint">{e.asset.issuer.slice(0, 4)}…{e.asset.issuer.slice(-4)}</div>}
      </td>
      <td className="px-4 py-3">
        <div className="text-[13px] text-faint">{KIND_LABEL[e.kind]}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {e.kind === 'transition' && e.earlier ? (
            <>
              <BandMark band={e.earlier.band} />
              <span aria-label="to" className="text-faint">→</span>
              <BandMark band={e.later.band} />
            </>
          ) : (
            <BandMark band={e.later.band} />
          )}
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums" title={`methodology ${e.methodologyVersion}, ${e.dataSource}`}>
        {e.later.ledgerSeq}
      </td>
      <td className="px-4 py-3">
        {e.flags.length === 0 ? <span className="text-faint">none</span> : <FlagsToggle flags={e.flags} />}
      </td>
    </>
  )
}

/** "N flags" that opens to the chips on the same line, running sideways rather than stacking. */
function FlagsToggle({ flags }: { flags: string[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap text-xs text-soft hover:text-ink"
      >
        <ChevronRight aria-hidden="true" size={14} strokeWidth={1.5} className={cn('transition-transform duration-150 ease-out', open && 'rotate-90')} />
        {flags.length} flag{flags.length === 1 ? '' : 's'}
      </button>
      {open && <Flags flags={flags} className="flex-nowrap whitespace-nowrap" />}
    </div>
  )
}
