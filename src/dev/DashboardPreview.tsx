// Dev-only dashboard preview, opened with ?dev=preview under `npm run dev`.
// It shows the two views the backend now serves and no dashboard draws yet: the
// Exposure Map (GET /exposures, SOW 2 Deliverable 1) and the collapse timeline
// (collapseEvents on GET /asset/{id}/history, Deliverable 2). A preview for Al to
// look at, not the dashboard: the frontend owner decides what carries over.
import { useMemo, useState, type ReactNode } from 'react'
import { BandMark } from '@/components/landing/primitives'
import { useKeelAssets, useKeelExposures, useKeelHealth, useKeelHistory } from '@/hooks/useKeelApi'
import type { KeelRequest } from '@/hooks/useKeelRequest'
import { API_BASE, API_MOCK, assetIdOf } from '@/lib/api/client'
import { formatRatio } from '@/lib/api/ratio'
import type { Band, CollapseEvent, ExposureRow, ExposureVerdict, HistoryResponse, RatioDisplay } from '@/lib/api/types'
import { formatUtc, shortAddress, splitDecimal } from '@/lib/format'

// The USTRY issuer runbook section 3.9 names. Preferred as the first timeline
// because its February collapse is the one the backtest report is about.
const USTRY = 'USTRY:GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC'

const BAND_VAR: Record<Band, string> = {
  LOW: 'var(--color-band-low)',
  MEDIUM: 'var(--color-band-medium)',
  HIGH: 'var(--color-band-high)',
  CRITICAL: 'var(--color-band-critical)',
}

// ---------------------------------------------------------------- pieces

/**
 * A decimal string as sent, integer digits grouped, nothing rounded. The whole
 * fraction stays in the DOM and in the tooltip; it is only clipped visually after
 * a few digits, the way the landing page's own decimal display does. Null is never 0.
 */
function Num({ v, unit, none = 'unknown' }: { v: string | null | undefined; unit?: string; none?: string }) {
  if (v === null || v === undefined) return <span className="text-faint italic">{none}</span>
  const { sign, int, frac } = splitDecimal(v)
  return (
    <span title={v} className="whitespace-nowrap tabular-nums text-ink">
      {sign}
      {int}
      {frac && (
        <span className="inline-block max-w-[5ch] overflow-hidden align-bottom text-ellipsis text-faint">.{frac}</span>
      )}
      {unit && <span className="text-faint"> {unit}</span>}
    </span>
  )
}

const VERDICT: Record<ExposureVerdict, { label: string; colour: string; meaning: string }> = {
  EXCEEDS: { label: 'EXCEEDS', colour: 'var(--color-band-critical)', meaning: 'Supplied value is larger than the market can safely absorb' },
  WITHIN: { label: 'WITHIN', colour: 'var(--color-band-low)', meaning: 'Supplied value fits inside Keel’s capacity' },
  EXPOSURE_UNPRICED: { label: 'UNPRICED', colour: 'var(--color-band-high)', meaning: 'Supplied, but Keel has no price: not safe and not zero' },
  UNKNOWN: { label: 'UNKNOWN', colour: 'var(--color-band-medium)', meaning: 'Keel has no capacity figure to compare against' },
  NO_EXPOSURE: { label: 'NO EXPOSURE', colour: 'var(--color-faint)', meaning: 'Nothing supplied in any pool' },
}

function Verdict({ v }: { v: ExposureVerdict }) {
  const d = VERDICT[v]
  return (
    <span
      title={d.meaning}
      className="inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap"
      style={{ color: d.colour, borderColor: d.colour }}
    >
      {d.label}
    </span>
  )
}

function Panel({ title, sub, children }: { title: string; sub: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border border-line bg-raised p-4 sm:p-6">
      <div className="space-y-1">
        <h2 className="font-sans text-lg font-semibold text-ink">{title}</h2>
        <p className="text-soft">{sub}</p>
      </div>
      {children}
    </section>
  )
}

function Status<T>({ state, children }: { state: KeelRequest<T>; children: (body: T) => ReactNode }) {
  if (state.status === 'idle') return <p className="text-faint">Pick an asset.</p>
  if (state.status === 'loading') return <p className="text-soft">Loading…</p>
  if (state.status === 'error') {
    return (
      <p className="text-band-critical">
        {state.error.code} (HTTP {state.error.status ?? 'none'}): {state.error.message}{' '}
        <button type="button" onClick={state.refetch} className="underline">
          retry
        </button>
      </p>
    )
  }
  return <>{children(state.data.body)}</>
}

function duration(fromIso: string, toIso: string): string {
  const s = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 1000))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`
}

// ---------------------------------------------------------------- exposure map

const VERDICT_ORDER: ExposureVerdict[] = ['EXCEEDS', 'EXPOSURE_UNPRICED', 'UNKNOWN', 'WITHIN', 'NO_EXPOSURE']

function rowKey(r: ExposureRow) {
  return r.contractAddress
}

function ExposureMap({ onPick }: { onPick: (assetId: string) => void }) {
  const exposures = useKeelExposures()
  const [open, setOpen] = useState<string | null>(null)

  return (
    <Panel
      title="Blend exposure beside Keel capacity"
      sub="What Blend v2 pools hold of each asset, next to the largest collateral position Keel says that asset’s market can absorb (C_max). Exposure is an upper bound: total supplied, not net of borrowing."
    >
      <Status state={exposures}>
        {(body) => {
          const monitored = body.items
            .filter((r) => r.coverage === 'MONITORED')
            .sort((a, b) => VERDICT_ORDER.indexOf(a.verdict) - VERDICT_ORDER.indexOf(b.verdict) || a.asset.code.localeCompare(b.asset.code))
          const others = body.items.filter((r) => r.coverage !== 'MONITORED')
          const counts = VERDICT_ORDER.map((v) => [v, monitored.filter((r) => r.verdict === v).length] as const).filter(([, n]) => n > 0)
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {counts.map(([v, n]) => (
                  <div key={v} className="flex items-center gap-2 rounded border border-line px-3 py-2">
                    <Verdict v={v} />
                    <span className="font-sans text-lg font-semibold text-ink tabular-nums">{n}</span>
                  </div>
                ))}
                <div className="flex items-center gap-2 rounded border border-line px-3 py-2 text-soft">
                  {body.coverageCounts.monitored} monitored · {body.coverageCounts.quoteAsset} quote asset · {body.coverageCounts.notMonitored} not monitored
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[56rem] border-collapse text-left">
                  <thead className="text-faint">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-4 font-normal">Asset</th>
                      <th className="py-2 pr-4 font-normal">Verdict</th>
                      <th className="py-2 pr-4 text-right font-normal">Exposure (USDC, upper bound)</th>
                      <th className="py-2 pr-4 text-right font-normal">C_max (USDC)</th>
                      <th className="py-2 pr-4 text-right font-normal">Exposure / C_max</th>
                      <th className="py-2 pr-4 text-right font-normal">Sell depth at liquidation</th>
                      <th className="py-2 pr-4 font-normal">Pools</th>
                      <th className="py-2 font-normal">Ledger</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monitored.map((r) => (
                      <MonitoredRow
                        key={rowKey(r)}
                        r={r}
                        display={body.ratioDisplay}
                        open={open === rowKey(r)}
                        onToggle={() => setOpen(open === rowKey(r) ? null : rowKey(r))}
                        onPick={onPick}
                      />
                    ))}
                    {others.map((r) => (
                      <tr key={rowKey(r)} className="border-b border-line align-top text-soft">
                        <td className="py-2 pr-4 whitespace-nowrap">
                          {r.asset ? (
                            <span className="text-ink">{r.asset.code}</span>
                          ) : (
                            <span className="text-faint">{shortAddress(r.contractAddress)}</span>
                          )}
                          <div className="text-[11px] text-faint">
                            {r.coverage === 'QUOTE_ASSET' ? 'quote asset, the unit Keel measures in' : 'not monitored by Keel'}
                          </div>
                        </td>
                        <td className="py-2 pr-4 text-faint italic">no verdict</td>
                        <td className="py-2 pr-4 text-right">
                          <Num v={r.suppliedUnits} unit="units" />
                        </td>
                        <td className="py-2 pr-4 text-right text-faint italic" colSpan={3}>
                          no Keel figure for this reserve
                        </td>
                        <td className="py-2 pr-4">{r.pools.length}</td>
                        <td className="py-2 tabular-nums">{r.ledgerSeq}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-faint">
                Methodology {body.methodologyVersion}. Supplied basis {body.suppliedBasis}. Ratios shown to {body.ratioDisplay.decimalPlaces} places,
                rounded {body.ratioDisplay.rounding.toLowerCase()}. Every reserve is listed, including those Keel has no figure for (DEC-028).
              </p>
            </div>
          )
        }}
      </Status>
    </Panel>
  )
}

function MonitoredRow({
  r,
  display,
  open,
  onToggle,
  onPick,
}: {
  r: Extract<ExposureRow, { coverage: 'MONITORED' }>
  display: RatioDisplay
  open: boolean
  onToggle: () => void
  onPick: (assetId: string) => void
}) {
  const ratio = formatRatio(r.ratioA, display)
  return (
    <>
      <tr className="cursor-pointer border-b border-line align-top hover:bg-sunk" onClick={onToggle}>
        <td className="py-2 pr-4 whitespace-nowrap">
          <span className="text-ink">{r.asset.code}</span>
          {r.asset.issuer && <span className="text-faint"> {shortAddress(r.asset.issuer)}</span>}
          <div>
            <button
              type="button"
              className="text-[11px] text-soft underline hover:text-ink"
              onClick={(e) => {
                e.stopPropagation()
                onPick(assetIdOf(r.asset))
              }}
            >
              collapse timeline ↓
            </button>
          </div>
        </td>
        <td className="py-2 pr-4">
          <Verdict v={r.verdict} />
          {r.capacityIsZero && <div className="text-[11px] text-band-critical">capacity is zero</div>}
        </td>
        <td className="py-2 pr-4 text-right">
          <Num v={r.exposureUsdc} none="no price" />
        </td>
        <td className="py-2 pr-4 text-right">
          <Num v={r.maxSafeCollateral} />
          {r.bindingTerm && <div className="text-[11px] text-faint">bound by {r.bindingTerm.toLowerCase()}</div>}
        </td>
        <td className="py-2 pr-4 text-right">
          {ratio === null ? <span className="text-faint italic">no ratio</span> : <span className="font-semibold text-ink tabular-nums">{ratio}×</span>}
        </td>
        <td className="py-2 pr-4 text-right">
          <Num v={r.sellDepthAtLiquidationDelta} />
        </td>
        <td className="py-2 pr-4">{r.pools.length}</td>
        <td className="py-2 tabular-nums">
          {r.ledgerSeq}
          {r.ledgerGap > 0 && <div className="text-[11px] text-faint">gap {r.ledgerGap} ledgers</div>}
        </td>
      </tr>
      {open && (
        <tr className="border-b border-line bg-sunk">
          <td colSpan={8} className="space-y-3 px-3 py-3">
            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-3">
              <span className="text-soft">
                Liquidation term <Num v={r.maxSafeCollateralLiquidation} />
              </span>
              <span className="text-soft">
                Manipulation term <Num v={r.maxSafeCollateralManipulation} none={r.manipulationState?.toLowerCase() ?? 'unknown'} />
              </span>
              <span className="text-soft">
                Mid price <Num v={r.midPrice} unit="USDC" />
              </span>
              <span className="text-soft">R_liq {formatRatio(r.ratioLiq, display) ?? '—'}</span>
              <span className="text-soft">R_man {formatRatio(r.ratioMan, display) ?? '—'}</span>
              <span className="text-soft">Keel reading at ledger {r.keelLedgerSeq}</span>
            </div>
            <table className="text-left">
              <thead className="text-faint">
                <tr>
                  <th className="pr-6 font-normal">Pool</th>
                  <th className="pr-6 text-right font-normal">Supplied (units)</th>
                  <th className="pr-6 text-right font-normal">Exposure (USDC)</th>
                  <th className="font-normal">Ledger</th>
                </tr>
              </thead>
              <tbody>
                {r.pools.map((p) => (
                  <tr key={p.poolAddress}>
                    <td className="pr-6 text-soft">{shortAddress(p.poolAddress)}</td>
                    <td className="pr-6 text-right">
                      <Num v={p.suppliedUnits} />
                    </td>
                    <td className="pr-6 text-right">
                      <Num v={p.exposureUsdc} none="no price" />
                    </td>
                    <td className="tabular-nums text-soft">{p.poolLedgerSeq}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="list-disc space-y-0.5 pl-5 text-faint">
              {r.caveats.map((c) => (
                <li key={c.code}>{c.text}</li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </>
  )
}

// ---------------------------------------------------------------- collapse timeline

function Timeline({ h }: { h: HistoryResponse }) {
  const points = useMemo(() => [...h.points].sort((a, b) => a.ledgerSeq - b.ledgerSeq), [h.points])
  if (points.length === 0) return <p className="text-faint">No stored readings for this asset.</p>

  const t0 = Date.parse(points[0].ledgerClosedAt)
  const t1 = Date.parse(points[points.length - 1].ledgerClosedAt)
  const span = Math.max(1, t1 - t0)
  const W = 1000
  const x = (iso: string) => ((Date.parse(iso) - t0) / span) * W
  const last = points[points.length - 1]
  const longGapMs = h.collapseRule.longGapSeconds * 1000

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${W} 64`} preserveAspectRatio="none" className="h-20 w-full rounded border border-line bg-sunk" role="img" aria-label="Band over time with collapse events">
        {h.collapseEvents.map((e, i) => {
          const a = x(e.entry.atLedgerClosedAt)
          const b = x(e.exit?.atLedgerClosedAt ?? last.ledgerClosedAt)
          return <rect key={i} x={a} y={0} width={Math.max(1.5, b - a)} height={64} fill="var(--color-band-critical)" opacity={0.18} />
        })}
        {points.map((p, i) => {
          const next = points[i + 1]
          if (!next) return null
          const gap = Date.parse(next.ledgerClosedAt) - Date.parse(p.ledgerClosedAt)
          if (gap > longGapMs) return null
          const a = x(p.ledgerClosedAt)
          return <rect key={p.ledgerSeq} x={a} y={24} width={Math.max(0.6, x(next.ledgerClosedAt) - a)} height={16} fill={BAND_VAR[p.band]} />
        })}
        {h.collapseEvents.map((e, i) =>
          e.exitQualifiedLedgerClosedAt ? (
            <line
              key={`q${i}`}
              x1={x(e.exitQualifiedLedgerClosedAt)}
              x2={x(e.exitQualifiedLedgerClosedAt)}
              y1={4}
              y2={60}
              stroke="var(--color-ink)"
              strokeDasharray="3 3"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ) : null,
        )}
      </svg>
      <div className="flex justify-between text-[11px] text-faint">
        <span>{formatUtc(points[0].ledgerClosedAt)}</span>
        <span>
          {points.length} readings, {h.resolution} resolution, source {h.dataSource}
        </span>
        <span>{formatUtc(last.ledgerClosedAt)}</span>
      </div>
      <div className="flex flex-wrap gap-4 text-[11px] text-soft">
        {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((b) => (
          <BandMark key={b} band={b} className="text-[11px]" />
        ))}
        <span>
          <span className="inline-block h-2.5 w-4 align-middle" style={{ background: 'var(--color-band-critical)', opacity: 0.3 }} /> collapse event
        </span>
        <span>┆ exit confirmed</span>
        <span>blank: gap longer than {h.collapseRule.longGapSeconds / 60} min</span>
      </div>
    </div>
  )
}

function EventTable({ events, lastIso }: { events: CollapseEvent[]; lastIso: string }) {
  if (events.length === 0) return <p className="text-soft">No collapse event in these readings.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] border-collapse text-left">
        <thead className="text-faint">
          <tr className="border-b border-line">
            <th className="py-2 pr-4 font-normal">#</th>
            <th className="py-2 pr-4 font-normal">Entered CRITICAL</th>
            <th className="py-2 pr-4 font-normal">Left CRITICAL</th>
            <th className="py-2 pr-4 font-normal">Exit confirmed</th>
            <th className="py-2 pr-4 font-normal">Duration</th>
            <th className="py-2 font-normal">Notes</th>
          </tr>
        </thead>
        <tbody>
          {[...events].reverse().map((e, i) => (
            <tr key={e.entry.atLedgerSeq} className="border-b border-line align-top">
              <td className="py-2 pr-4 text-faint">{events.length - i}</td>
              <td className="py-2 pr-4">
                <div className="text-ink">{formatUtc(e.entry.atLedgerClosedAt)}</div>
                <div className="text-[11px] text-faint">ledger {e.entry.atLedgerSeq}</div>
              </td>
              <td className="py-2 pr-4">
                {e.exit ? (
                  <>
                    <div className="text-ink">{formatUtc(e.exit.atLedgerClosedAt)}</div>
                    <div className="text-[11px] text-faint">ledger {e.exit.atLedgerSeq}</div>
                  </>
                ) : (
                  <span className="font-semibold text-band-critical">ongoing</span>
                )}
              </td>
              <td className="py-2 pr-4">
                {e.exitQualifiedLedgerClosedAt ? (
                  <>
                    <div className="text-soft">{formatUtc(e.exitQualifiedLedgerClosedAt)}</div>
                    <div className="text-[11px] text-faint">ledger {e.exitQualifiedLedgerSeq}</div>
                  </>
                ) : (
                  <span className="text-faint">not yet</span>
                )}
              </td>
              <td className="py-2 pr-4 tabular-nums text-ink">
                {duration(e.entry.atLedgerClosedAt, e.exit?.atLedgerClosedAt ?? lastIso)}
                {e.ongoing && <span className="text-faint"> so far</span>}
              </td>
              <td className="py-2 text-[11px] text-soft">
                {e.openAtStart && <div>already CRITICAL at the first stored reading; may have started earlier</div>}
                {e.longGap && <div>a gap of {Math.round((e.longestGapSeconds ?? 0) / 60)} min inside the event</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CollapseTimeline({ assetId, options, onPick }: { assetId: string | null; options: string[]; onPick: (id: string) => void }) {
  const history = useKeelHistory(assetId)
  return (
    <Panel
      title="Collapse timeline"
      sub="When the asset entered and left a collapsed (CRITICAL) state, under the rule in docs/methodology/13-collapse-timeline.md. An exit counts only after enough clean readings follow it."
    >
      <label className="flex flex-wrap items-center gap-2 text-soft">
        Asset
        <select
          value={assetId ?? ''}
          onChange={(e) => onPick(e.target.value)}
          className="max-w-full rounded border border-line-strong bg-sunk px-2 py-1 text-ink"
        >
          {options.map((id) => {
            const [code, issuer] = id.split(':')
            return (
              <option key={id} value={id}>
                {code}
                {issuer ? ` ${shortAddress(issuer)}` : ''}
              </option>
            )
          })}
        </select>
      </label>
      <Status state={history}>
        {(h) => (
          <div className="space-y-4">
            <Timeline h={h} />
            <EventTable events={h.collapseEvents} lastIso={h.points.reduce((m, p) => (p.ledgerClosedAt > m ? p.ledgerClosedAt : m), '')} />
            <p className="text-faint">
              Rule: exit after {h.collapseRule.minCleanReadings} clean readings spanning at least {h.collapseRule.minCleanSpanSeconds / 60} min. Methodology{' '}
              {h.methodologyVersion}. Ledgers {h.from} to {h.to}.
            </p>
          </div>
        )}
      </Status>
    </Panel>
  )
}

// ---------------------------------------------------------------- page

export default function DashboardPreview() {
  const health = useKeelHealth()
  const assets = useKeelAssets({ limit: 200 })
  const exposures = useKeelExposures()
  const [picked, setPicked] = useState<string | null>(null)

  const options = useMemo(() => {
    const ids = new Set<string>()
    if (exposures.status === 'success') {
      for (const r of exposures.data.body.items) if (r.coverage === 'MONITORED') ids.add(assetIdOf(r.asset))
    }
    if (assets.status === 'success') for (const a of assets.data.body.items) ids.add(assetIdOf(a.asset))
    return [...ids].sort((a, b) => a.localeCompare(b))
  }, [assets, exposures])

  const assetId = picked ?? (options.includes(USTRY) ? USTRY : (options[0] ?? null))

  const pick = (id: string) => {
    setPicked(id)
    document.getElementById('timeline')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="min-h-screen bg-ground px-4 py-8 font-mono text-[13px] leading-relaxed text-ink sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="space-y-1">
          <p className="text-[11px] tracking-widest text-band-medium uppercase">Dev preview, not the dashboard</p>
          <h1 className="font-sans text-2xl font-semibold">Keel: lending exposure and collapse timeline</h1>
          <p className="text-soft">
            Data {API_MOCK ? 'from the contract mocks in src/data/mocks/' : `live through ${API_BASE}`}.
            {health.status === 'success' && (
              <>
                {' '}
                Latest scan ledger {health.data.body.latestScanLedgerSeq ?? 'none'}, methodology {health.data.body.methodologyVersion}, build{' '}
                {health.data.body.buildRevision?.slice(0, 8) ?? 'unknown'}.
              </>
            )}
          </p>
        </header>

        <ExposureMap onPick={pick} />
        <div id="timeline">
          <CollapseTimeline assetId={assetId} options={options} onPick={setPicked} />
        </div>
        <p className="text-[11px] text-faint">
          Thresholds are chosen, not calibrated. This is a liquidity reading, not a credit decision. A missing figure is unknown, never zero.
        </p>
      </div>
    </div>
  )
}
