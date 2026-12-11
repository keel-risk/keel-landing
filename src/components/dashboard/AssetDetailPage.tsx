import { BandMark, Provenance } from '@/components/landing/primitives'
import { Link } from '@/lib/router'
import { keelApi, type ApiResult, type AssetDetail, type HistoryResponse, type Band } from '@/lib/keel-api'
import { BAND_COPY, FLAG_COPY, fmtAmount } from '@/lib/dashboard-format'
import { deltaLabel, formatUtc } from '@/lib/format'
import { useKeelApi, type Loadable } from '@/hooks/useKeelApi'
import { ApiError, DashboardShell, Flags, Loading, Notice, Section, Stat } from './Shell'

// Same pattern as the contract's AssetId parameter.
const ASSET_ID = /^(XLM|[A-Za-z0-9]{1,12}:G[A-Z2-7]{55})$/

const BAND_VAR: Record<Band, string> = {
  LOW: 'bg-band-low',
  MEDIUM: 'bg-band-medium',
  HIGH: 'bg-band-high',
  CRITICAL: 'bg-band-critical',
}

function invalidId<T>(): Promise<ApiResult<T>> {
  return Promise.resolve({ ok: false, status: 400, code: 'INVALID_ASSET_ID', message: 'Use CODE:ISSUER or XLM.' })
}

export function AssetDetailPage({ assetId }: { assetId: string }) {
  const valid = ASSET_ID.test(assetId)
  const depth = useKeelApi<AssetDetail>(() => (valid ? keelApi.depth(assetId) : invalidId()), `depth|${assetId}`)
  const hist = useKeelApi<HistoryResponse>(() => (valid ? keelApi.history(assetId) : invalidId()), `hist|${assetId}`)

  return (
    <DashboardShell>
      <Section className="pt-12">
        <Link to="/assets" className="text-sm text-faint hover:text-ink">← All assets</Link>
        {!valid && <div className="mt-6"><ApiError title="Not a valid asset id." code="INVALID_ASSET_ID" message="Use CODE:ISSUER or XLM." /></div>}
        {valid && depth.state === 'loading' && <div className="mt-6"><Loading /></div>}
        {valid && depth.state === 'done' && !depth.result.ok && (
          <div className="mt-6">
            <ApiError
              title={depth.result.code === 'ASSET_NOT_MONITORED' ? 'This asset is not monitored.' : 'No metrics for this asset yet.'}
              code={depth.result.code}
              message={depth.result.message}
            />
          </div>
        )}
        {valid && depth.state === 'done' && depth.result.ok && <Header d={depth.result.data} />}
      </Section>

      {valid && depth.state === 'done' && depth.result.ok && (
        <>
          <FlagsSection d={depth.result.data} />
          <DepthSection d={depth.result.data} />
          <CostSection d={depth.result.data} />
          <HoldersSection d={depth.result.data} />
          <HistorySection hist={hist} code={depth.result.data.asset.code} />
        </>
      )}
    </DashboardShell>
  )
}

function Header({ d }: { d: AssetDetail }) {
  return (
    <div className="mt-6">
      <div className="text-[13px] text-faint">Asset detail</div>
      <h1 className="title mt-1 text-[clamp(30px,4vw,44px)]">
        {d.asset.code} <span className="text-faint">/ {d.quote.code}</span>
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <BandMark band={d.band} />
        <span className="font-mono text-xs text-faint">confidence {d.bandConfidence}</span>
      </div>
      <p className="lede">{BAND_COPY[d.band]}</p>
      {d.asset.issuer && <p className="mt-2 break-all font-mono text-xs text-faint">{d.asset.issuer}</p>}
      <div className="mt-4">
        <Provenance ledger={d.ledgerSeq} methodology={d.methodologyVersion} extra={<span>Computed {formatUtc(d.computedAt)}</span>} />
      </div>
    </div>
  )
}

function FlagsSection({ d }: { d: AssetDetail }) {
  return (
    <Section>
      <h2 className="title text-[22px]">Flags</h2>
      <p className="lede">Each flag is reported on its own. The band is the worst of them.</p>
      <div className="mt-5 grid gap-2.5">
        {d.flags.length === 0 && <p className="text-soft">No flag is triggered.</p>}
        {d.flags.map((f) => (
          <div key={f} className="rounded-lg border border-line bg-raised p-4">
            <Flags flags={[f]} />
            <div className="mt-2 text-sm text-soft">{FLAG_COPY[f] ?? 'Triggered flag. See the methodology.'}</div>
          </div>
        ))}
      </div>
      {d.unevaluatedFlags.length > 0 && (
        <div className="mt-4">
          <Notice title="Some flags are not evaluated yet.">
            <Flags flags={d.unevaluatedFlags} /> <span className="text-faint">Unevaluated is not the same as safe.</span>
          </Notice>
        </div>
      )}
      {d.warnings.map((w) => (
        <div key={w} className="mt-4">
          <Notice title="Warning" tone="warn">{w}</Notice>
        </div>
      ))}
    </Section>
  )
}

function DepthSection({ d }: { d: AssetDetail }) {
  return (
    <Section>
      <h2 className="title text-[22px]">Depth</h2>
      <p className="lede">How much can be bought or sold before the price moves by this much, in {d.quote.code}.</p>
      <div className="mt-5 overflow-x-auto rounded-lg border border-line bg-raised">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-[13px] text-faint">
              <th className="px-4 py-3 font-normal">Move</th>
              <th className="px-4 py-3 text-right font-normal">Buy side</th>
              <th className="px-4 py-3 text-right font-normal">Sell side</th>
              <th className="px-4 py-3 text-right font-normal">From order book</th>
              <th className="px-4 py-3 text-right font-normal">From pools</th>
            </tr>
          </thead>
          <tbody>
            {d.depth.map((p) => (
              <tr key={p.delta} className="border-t border-line">
                <td className="px-4 py-3 font-mono">±{deltaLabel(p.delta)}</td>
                <td className="px-4 py-3 text-right font-mono">{fmtAmount(p.buySide)}</td>
                <td className="px-4 py-3 text-right font-mono">{fmtAmount(p.sellSide)}</td>
                <td className="px-4 py-3 text-right font-mono">{fmtAmount(p.fromSdex)}</td>
                <td className="px-4 py-3 text-right font-mono">{fmtAmount(p.fromAmm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 grid overflow-hidden rounded-lg border border-line bg-raised md:grid-cols-3">
        <Stat label="Recommended max safe collateral" value={d.maxSafeCollateral === null ? 'not measurable' : fmtAmount(d.maxSafeCollateral)} note={d.maxSafeCollateral === null ? 'Keel could not compute it. This is not zero.' : d.quote.code} />
        <Stat label="Mid price" value={fmtAmount(d.midPrice)} note={`price source: ${d.priceSource}`} />
        <Stat label="Spread" value={d.spreadPct ? `${fmtAmount(d.spreadPct)}%` : 'not measurable'} note="order book spread" />
      </div>
    </Section>
  )
}

function CostSection({ d }: { d: AssetDetail }) {
  return (
    <Section>
      <h2 className="title text-[22px]">Cost to move the price</h2>
      <p className="lede">The amount needed to shift the price by each step. Compare it with the loan a manipulated price could unlock.</p>
      <div className="mt-5 overflow-x-auto rounded-lg border border-line bg-raised">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-[13px] text-faint">
              <th className="px-4 py-3 font-normal">Price move</th>
              <th className="px-4 py-3 text-right font-normal">Target price</th>
              <th className="px-4 py-3 text-right font-normal">Cost</th>
              <th className="px-4 py-3 font-normal">Reachable</th>
            </tr>
          </thead>
          <tbody>
            {d.manipulationCostCombined.map((m) => (
              <tr key={m.delta} className="border-t border-line">
                <td className="px-4 py-3 font-mono">+{m.delta * 100}%</td>
                <td className="px-4 py-3 text-right font-mono">{fmtAmount(m.targetPrice)}</td>
                <td className="px-4 py-3 text-right font-mono">{fmtAmount(m.cost)}</td>
                <td className="px-4 py-3">{m.reachable ? 'yes' : <span className="text-faint">no</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

function HoldersSection({ d }: { d: AssetDetail }) {
  return (
    <Section>
      <h2 className="title text-[22px]">Holders and trading</h2>
      <div className="mt-5 grid overflow-hidden rounded-lg border border-line bg-raised md:grid-cols-3">
        <Stat label="Top holder share" value={d.holderTop1Pct ? `${fmtAmount(d.holderTop1Pct)}%` : 'not measurable'} />
        <Stat label="Top 10 holders share" value={d.holderTop10Pct ? `${fmtAmount(d.holderTop10Pct)}%` : 'not measurable'} />
        <Stat label="Last genuine trade" value={d.lastGenuineTrade ? formatUtc(d.lastGenuineTrade.at) : 'none on record'} mono={false} />
      </div>
      {d.volumeToSupply && (
        <div className="mt-4 grid overflow-hidden rounded-lg border border-line bg-raised md:grid-cols-3">
          <Stat label="Volume to supply, 24h" value={d.volumeToSupply.d1 ?? 'not measurable'} />
          <Stat label="Volume to supply, 7 days" value={d.volumeToSupply.d7 ?? 'not measurable'} />
          <Stat label="Volume to supply, 30 days" value={d.volumeToSupply.d30 ?? 'not measurable'} />
        </div>
      )}
    </Section>
  )
}

function HistorySection({ hist, code }: { hist: Loadable<HistoryResponse>; code: string }) {
  return (
    <Section>
      <h2 className="title text-[22px]">History</h2>
      {hist.state === 'loading' && <div className="mt-4"><Loading /></div>}
      {hist.state === 'done' && !hist.result.ok && (
        <div className="mt-4">
          <ApiError
            title={hist.result.code === 'HISTORICAL_UNAVAILABLE' ? 'Historical data is not available yet.' : 'History could not be loaded.'}
            code={hist.result.code}
            message={hist.result.message}
          />
        </div>
      )}
      {hist.state === 'done' && hist.result.ok && <History h={hist.result.data} code={code} />}
    </Section>
  )
}

function History({ h, code }: { h: HistoryResponse; code: string }) {
  const banded = h.points.filter((p) => p.band)
  if (h.points.length === 0) {
    return <div className="mt-4"><Notice title="No stored readings for this asset yet.">The history fills in as scans run.</Notice></div>
  }
  return (
    <>
      <div className="mt-4 text-sm text-faint">{code}, band over {banded.length} readings</div>
      <div className="mt-2 flex h-11 w-full overflow-hidden rounded-lg border border-line" role="img" aria-label={`Bands over ${banded.length} readings: ${banded.map((p) => p.band).join(', ')}`}>
        {banded.map((p) => (
          <div key={p.ledgerSeq} title={`${p.band}, ledger ${p.ledgerSeq}`} className={`h-full min-w-[2px] flex-1 ${p.band ? BAND_VAR[p.band] : ''}`} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as Band[]).map((b) => <BandMark key={b} band={b} />)}
      </div>
      <div className="mt-5 overflow-x-auto rounded-lg border border-line bg-raised">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-[13px] text-faint">
              <th className="px-4 py-3 font-normal">Closed</th>
              <th className="px-4 py-3 text-right font-normal">Ledger</th>
              <th className="px-4 py-3 font-normal">Band</th>
              <th className="px-4 py-3 font-normal">Flags</th>
            </tr>
          </thead>
          <tbody>
            {h.points.slice(-40).reverse().map((p) => (
              <tr key={p.ledgerSeq} className="border-t border-line">
                <td className="px-4 py-3">{formatUtc(p.ledgerClosedAt)}</td>
                <td className="px-4 py-3 text-right font-mono">{p.ledgerSeq}</td>
                <td className="px-4 py-3">{p.band ? <BandMark band={p.band} /> : <span className="text-faint">none</span>}</td>
                <td className="px-4 py-3"><Flags flags={p.flags ?? []} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {h.gaps.map((g) => (
        <div key={`${g.from}-${g.to}`} className="mt-4">
          <Notice title={`No readings between ledgers ${g.from} and ${g.to}`}>{g.reason}</Notice>
        </div>
      ))}
      {h.collapseEvents && h.collapseEvents.length > 0 && (
        <div className="mt-6">
          <div className="mb-2 text-sm text-faint">Collapse events</div>
          <div className="overflow-x-auto rounded-lg border border-line bg-raised">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-[13px] text-faint">
                  <th className="px-4 py-3 font-normal">Entered</th>
                  <th className="px-4 py-3 font-normal">Left</th>
                  <th className="px-4 py-3 text-right font-normal">Longest gap</th>
                </tr>
              </thead>
              <tbody>
                {h.collapseEvents.map((e, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-4 py-3">{e.entry?.atLedgerClosedAt ? formatUtc(e.entry.atLedgerClosedAt) : e.openAtStart ? 'before the record starts' : 'none'}</td>
                    <td className="px-4 py-3">{e.ongoing ? <span className="text-faint">still collapsed</span> : e.exit?.atLedgerClosedAt ? formatUtc(e.exit.atLedgerClosedAt) : 'none'}</td>
                    <td className="px-4 py-3 text-right font-mono">{e.longestGapSeconds} s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
