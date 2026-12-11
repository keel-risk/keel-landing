// Dev-only smoke page for the API layer, opened with ?dev=api under `npm run dev`.
// It calls every endpoint through the hooks and prints the key fields as sent.
// Not a dashboard: no layout decisions here are meant to carry over.
import { useState, type ReactNode } from 'react'
import { BandMark } from '@/components/landing/primitives'
import {
  useKeelAssets,
  useKeelDepth,
  useKeelExposures,
  useKeelHealth,
  useKeelHistory,
  useKeelMethodology,
} from '@/hooks/useKeelApi'
import type { KeelRequest } from '@/hooks/useKeelRequest'
import { API_BASE, API_MOCK, assetIdOf } from '@/lib/api/client'
import { formatRatio } from '@/lib/api/ratio'
import type { AssetSummary, HistoryQuery, KeelResponse } from '@/lib/api/types'

// ---------------------------------------------------------------- pieces

function Null({ note }: { note?: string | null }) {
  return (
    <span className="text-faint">
      null <span className="italic">({note ?? 'not measured, no reason recorded'})</span>
    </span>
  )
}

/** A value exactly as the API sent it. Null is never shown as 0 or a dash. */
function V({ v, note }: { v: string | number | boolean | null | undefined; note?: string | null }) {
  if (v === undefined) return <span className="text-faint">absent</span>
  if (v === null) return <Null note={note} />
  return <span className="break-all text-ink">{String(v)}</span>
}

const row = (label: string, value: ReactNode): [string, ReactNode] => [label, value]

function Fields({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 sm:grid-cols-[minmax(10rem,max-content)_1fr] sm:gap-y-1">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="pt-1.5 text-soft sm:pt-0">{k}</dt>
          <dd className="min-w-0 wrap-anywhere">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function List({ items, empty }: { items: string[]; empty: string }) {
  return items.length === 0 ? <span className="text-faint">{empty}</span> : <span className="break-all text-ink">{items.join(', ')}</span>
}

function HeaderLine({ res }: { res: KeelResponse<unknown> }) {
  return (
    <p className="text-soft">
      HTTP {res.status}. X-Keel-Staleness-Seconds: <V v={res.headers.stalenessSeconds} note="header not sent" />. X-Keel-Methodology-Version:{' '}
      <V v={res.headers.methodologyVersion} note="header not sent" />.
    </p>
  )
}

function Section<T>({ title, request, state, children }: { title: string; request: string; state: KeelRequest<T>; children: (res: KeelResponse<T>) => ReactNode }) {
  return (
    <section className="space-y-3 border-t border-line py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-sans text-base font-semibold text-ink">{title}</h2>
        <button type="button" onClick={state.refetch} className="rounded border border-line-strong px-2 py-0.5 text-soft hover:text-ink">
          Refetch
        </button>
      </div>
      <p className="break-all text-faint">GET {request}</p>
      {state.status === 'loading' && <p className="text-soft">Loading</p>}
      {state.status === 'idle' && <p className="text-faint">Idle, waiting for an asset</p>}
      {state.status === 'error' && (
        <p className="text-band-critical">
          {state.error.code} (HTTP {state.error.status ?? 'none'}): {state.error.message}
        </p>
      )}
      {state.status === 'success' && (
        <>
          <HeaderLine res={state.data} />
          {children(state.data)}
        </>
      )}
    </section>
  )
}

const byIdentity = (a: AssetSummary, b: AssetSummary) =>
  a.asset.code === b.asset.code ? (a.asset.issuer ?? '').localeCompare(b.asset.issuer ?? '') : a.asset.code < b.asset.code ? -1 : 1

// ---------------------------------------------------------------- error cases

function ErrorCase<T>({ label, request, expect, state }: { label: string; request: string; expect: { status: number; code?: string }; state: KeelRequest<T> }) {
  const got =
    state.status === 'error'
      ? { status: state.error.status, code: state.error.code as string | undefined, text: `${state.error.code}: ${state.error.message}` }
      : state.status === 'success'
        ? { status: state.data.status, code: undefined, text: 'a 200 body' }
        : null
  const ok = got !== null && got.status === expect.status && (expect.code === undefined || got.code === expect.code)
  return (
    <li className="space-y-1">
      <p className="text-ink">{label}</p>
      <p className="break-all text-faint">GET {request}</p>
      <p className="text-soft">
        Expected HTTP {expect.status}
        {expect.code ? ` ${expect.code}` : ''}.{' '}
        {got === null ? (
          'Waiting.'
        ) : (
          <>
            Got HTTP {got.status ?? 'none'}, {got.text.replace(/\.$/, '')}. <span className={ok ? 'text-band-low' : 'text-band-critical'}>{ok ? 'Matches' : 'Differs'}</span>
          </>
        )}
      </p>
    </li>
  )
}

// A deliberately invalid query: `from` without `to`, which the type forbids.
const FROM_WITHOUT_TO = { from: 1 } as unknown as HistoryQuery

function ErrorCases({ assetId }: { assetId: string | null }) {
  const badId = useKeelDepth('BAD')
  const ledger = useKeelDepth(assetId, { ledger: 1 })
  const badFlag = useKeelAssets({ hasFlag: 'NOPE' as never })
  const halfRange = useKeelHistory(assetId, FROM_WITHOUT_TO)
  // Mock health says historicalAvailable: true, so the mock replays instead of answering 503.
  const ledgerExpect = API_MOCK ? { status: assetId?.startsWith('USTRY:GBTV') ? 200 : 404 } : { status: 503, code: 'HISTORICAL_UNAVAILABLE' }
  return (
    <section className="space-y-3 border-t border-line py-6">
      <h2 className="font-sans text-base font-semibold text-ink">Error cases</h2>
      <ul className="space-y-4">
        <ErrorCase label="Malformed assetId" request="/asset/BAD/depth" expect={{ status: 400, code: 'INVALID_ASSET_ID' }} state={badId} />
        <ErrorCase label="Historical replay with ledger=1" request={`/asset/${assetId}/depth?ledger=1`} expect={ledgerExpect} state={ledger} />
        <ErrorCase label="Unknown flag" request="/assets?hasFlag=NOPE" expect={{ status: 400, code: 'INVALID_RANGE' }} state={badFlag} />
        <ErrorCase label="from without to" request={`/asset/${assetId}/history?from=1`} expect={{ status: 400, code: 'INVALID_RANGE' }} state={halfRange} />
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------- page

export default function ApiSmoke() {
  const health = useKeelHealth()
  const methodology = useKeelMethodology()
  const assets = useKeelAssets({ limit: 200 })
  const exposures = useKeelExposures()

  const sorted = assets.status === 'success' ? [...assets.data.body.items].sort(byIdentity) : []
  const [picked, setPicked] = useState<string | null>(null)
  const assetId = picked ?? (sorted[0] ? assetIdOf(sorted[0].asset) : null)
  const depth = useKeelDepth(assetId)
  const history = useKeelHistory(assetId)

  return (
    <div className="min-h-screen bg-ground px-4 py-8 font-mono text-[13px] leading-relaxed text-ink sm:px-8">
      <header className="space-y-1 pb-4">
        <h1 className="font-sans text-xl font-semibold">Keel API smoke test</h1>
        <p className="text-soft">
          Dev only. Base {API_BASE}. Mode: {API_MOCK ? 'mock, answering from src/data/mocks/' : 'live'}.
        </p>
      </header>

      <Section title="Health" request="/health" state={health}>
        {({ body: h }) => (
          <Fields
            rows={[
              row('status', <V v={h.status} />),
              row('latestScanLedgerSeq', <V v={h.latestScanLedgerSeq} />),
              row('latestScanAt', <V v={h.latestScanAt} />),
              row('assetsMonitored', <V v={h.assetsMonitored} />),
              row('historicalAvailable', <V v={h.historicalAvailable} />),
              row('methodologyVersion', <V v={h.methodologyVersion} />),
              row('buildRevision', <V v={h.buildRevision} />),
            ]}
          />
        )}
      </Section>

      <Section title="Methodology" request="/methodology" state={methodology}>
        {({ body: m }) => (
          <Fields
            rows={[
              row('version', <V v={m.version} />),
              row('calibrated', <V v={m.calibrated} />),
              row('calibrationNote', <V v={m.calibrationNote} />),
              row('documentUrl', <V v={m.documentUrl} />),
              row('thresholds', <span className="text-ink">{Object.keys(m.thresholds).sort().length} keys: {Object.keys(m.thresholds).sort().join(', ')}</span>),
            ]}
          />
        )}
      </Section>

      <Section title="Assets" request="/assets?limit=200" state={assets}>
        {({ body: l }) => (
          <>
            <Fields
              rows={[
                row('total / limit / offset', <V v={`${l.total} / ${l.limit} / ${l.offset}`} />),
                row('methodologyVersion', <V v={l.methodologyVersion} />),
              ]}
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] text-left">
                <thead className="text-soft">
                  <tr>
                    <th className="py-1 pr-4 font-normal">Asset</th>
                    <th className="pr-4 font-normal">Band</th>
                    <th className="pr-4 font-normal">Price source</th>
                    <th className="pr-4 font-normal">maxSafeCollateral</th>
                    <th className="pr-4 font-normal">Flags</th>
                    <th className="pr-4 font-normal">ledgerSeq</th>
                    <th className="font-normal" />
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((r) => {
                    const id = assetIdOf(r.asset)
                    return (
                      <tr key={id} className="border-t border-line align-top">
                        <td className="min-w-[18rem] py-1 pr-4 break-all">{id}</td>
                        <td className="pr-4 whitespace-nowrap">
                          <BandMark band={r.band} /> <span className="text-soft">{r.bandConfidence}</span>
                        </td>
                        <td className="pr-4">{r.priceSource}</td>
                        <td className="pr-4">
                          <V v={r.maxSafeCollateral} note="unknown" />
                        </td>
                        <td className="pr-4">
                          <List items={r.flags} empty="none triggered" />
                        </td>
                        <td className="pr-4">{r.ledgerSeq}</td>
                        <td>
                          <button
                            type="button"
                            onClick={() => setPicked(id)}
                            aria-pressed={id === assetId}
                            className={id === assetId ? 'text-ink underline' : 'text-soft hover:text-ink'}
                          >
                            {id === assetId ? 'Shown below' : 'Show'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Section>

      <Section title="Depth" request={`/asset/${assetId}/depth`} state={depth}>
        {({ body: d }) => {
          const notes = d.supportingNotes
          return (
            <Fields
              rows={[
                row('asset / quote', <V v={`${assetIdOf(d.asset)} / ${assetIdOf(d.quote)}`} />),
                row('ledgerSeq', <V v={d.ledgerSeq} />),
                row('ledgerClosedAt', <V v={d.ledgerClosedAt} />),
                row('methodologyVersion', <V v={d.methodologyVersion} />),
                row('dataSource', <V v={d.dataSource} />),
                row('priceSource', d.priceSource === 'none' ? <span className="text-band-critical">none, no executable price (a CRITICAL finding, not an error)</span> : <V v={d.priceSource} />),
                row('midPrice', <V v={d.midPrice} />),
                row('spreadPct', <V v={d.spreadPct} />),
                row('band', <span><BandMark band={d.band} /> <span className="text-soft">confidence {d.bandConfidence}</span></span>),
                row('flags (triggered)', <List items={d.flags} empty="none triggered" />),
                row('unevaluatedFlags', <List items={d.unevaluatedFlags} empty="none, every flag was checked" />),
                row('maxSafeCollateral', <V v={d.maxSafeCollateral} note="unknown" />),
                row('  liquidation term', <V v={d.maxSafeCollateralLiquidation} note="unknown" />),
                row('  manipulation term', <V v={d.maxSafeCollateralManipulation} note="not applicable" />),
                row(
                  'depth (buy / sell)',
                  <span className="text-ink">
                    {[...d.depth].sort((a, b) => a.delta - b.delta).map((p) => `${p.delta}: ${p.buySide} / ${p.sellSide}`).join('; ')}
                  </span>,
                ),
                row(
                  'manipulation, orderbook only',
                  <List
                    items={[...d.manipulationCostOrderbookOnly].sort((a, b) => a.delta - b.delta).map((c) => `${c.delta}: ${c.cost} (reachable ${c.reachable})`)}
                    empty="empty, no executable price"
                  />,
                ),
                row('oracleResistance', d.oracleResistance ? <V v={`ratio ${d.oracleResistance.ratio ?? 'null'}, window ${d.oracleResistance.windowSeconds} s`} /> : <Null note="see warnings" />),
                row('holderTop1Pct', <V v={d.holderTop1Pct} note={notes?.holders} />),
                row('holderTop10Pct', <V v={d.holderTop10Pct} note={notes?.holders} />),
                row('holderHhi', <V v={d.holderHhi} note={notes?.holders} />),
                row('tradesExcludedPct', <V v={d.tradesExcludedPct} note={notes?.tradesExcludedPct} />),
                row('volumeToSupply', d.volumeToSupply ? <V v={`d1 ${d.volumeToSupply.d1}, d7 ${d.volumeToSupply.d7}, d30 ${d.volumeToSupply.d30}`} /> : <Null note={notes?.volumeToSupply} />),
                row('lastGenuineTrade', d.lastGenuineTrade ? <V v={`${d.lastGenuineTrade.at} (ledger ${d.lastGenuineTrade.ledgerSeq})`} /> : <Null note={notes?.lastGenuineTrade} />),
                row('reconstruction', d.reconstruction ? <V v={`${d.reconstruction.stoppedAtFloor} of ${d.reconstruction.accountsWalked} walks stopped at the floor`} /> : <span className="text-faint">absent, a direct reading</span>),
                row('warnings', <span className="text-ink">{d.warnings.length === 0 ? 'none' : d.warnings.map((w, i) => <span key={i} className="block">{w}</span>)}</span>),
              ]}
            />
          )
        }}
      </Section>

      <Section title="History" request={`/asset/${assetId}/history`} state={history}>
        {({ body: h }) => (
          <Fields
            rows={[
              row('asset / quote', <V v={`${assetIdOf(h.asset)} / ${assetIdOf(h.quote)}`} />),
              row('dataSource', <V v={h.dataSource} />),
              row('from / to', <V v={`${h.from} / ${h.to}`} />),
              row('resolution', <V v={h.resolution} />),
              row('methodologyVersion', <V v={h.methodologyVersion} />),
              row('points', <V v={h.points.length} />),
              row('first / last ledgerSeq', h.points.length ? <V v={`${h.points[0].ledgerSeq} / ${h.points[h.points.length - 1].ledgerSeq}`} /> : <span className="text-faint">no points</span>),
              row('gaps', <List items={h.gaps.map((g) => `${g.from} to ${g.to}: ${g.reason}`)} empty="none" />),
            ]}
          />
        )}
      </Section>

      <Section title="Exposures" request="/exposures" state={exposures}>
        {({ body: e }) => (
          <>
            <Fields
              rows={[
                row('coverageCounts', <V v={`monitored ${e.coverageCounts.monitored}, quote asset ${e.coverageCounts.quoteAsset}, not monitored ${e.coverageCounts.notMonitored}`} />),
                row('ratioDisplay', <V v={`${e.ratioDisplay.decimalPlaces} places, ${e.ratioDisplay.rounding}`} />),
                row('suppliedBasis', <V v={e.suppliedBasis} />),
                row('methodologyVersion', <V v={e.methodologyVersion} />),
              ]}
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] text-left">
                <thead className="text-soft">
                  <tr>
                    <th className="py-1 pr-4 font-normal">Asset or contract</th>
                    <th className="pr-4 font-normal">Coverage</th>
                    <th className="pr-4 font-normal">Verdict</th>
                    <th className="pr-4 font-normal">exposureUsdc (upper bound)</th>
                    <th className="pr-4 font-normal">ratioA</th>
                    <th className="font-normal">ledgerSeq</th>
                  </tr>
                </thead>
                <tbody>
                  {e.items.map((r) => (
                    <tr key={r.contractAddress} className="border-t border-line align-top">
                      <td className="min-w-[18rem] py-1 pr-4 break-all">{r.asset ? assetIdOf(r.asset) : r.contractAddress}</td>
                      <td className="pr-4">{r.coverage}</td>
                      <td className="pr-4">{r.coverage === 'MONITORED' ? r.verdict : <span className="text-faint">no verdict for this coverage</span>}</td>
                      <td className="pr-4">
                        <V v={r.exposureUsdc} note="unknown" />
                      </td>
                      <td className="pr-4">
                        {r.coverage === 'MONITORED' ? <V v={formatRatio(r.ratioA, e.ratioDisplay)} note="no ratio for this verdict" /> : <span className="text-faint">not compared</span>}
                      </td>
                      <td>{r.ledgerSeq}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Section>

      <ErrorCases assetId={assetId} />
    </div>
  )
}
