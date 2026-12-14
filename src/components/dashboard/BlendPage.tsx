import { BandMark, Provenance } from '@/components/landing/primitives'
import type { Band } from '@/lib/api/types'
import { BLEND_USTRY_ID, EXPLOIT_DAY } from '@/lib/dashboard-format'
import { formatUtc } from '@/lib/format'
import { useKeelHistory } from '@/hooks/useKeelApi'
import { Amount, ApiError, DashboardShell, Flags, Loading, Notice, Section, Stat } from './Shell'

const BAND_VAR: Record<Band, string> = {
  LOW: 'bg-band-low',
  MEDIUM: 'bg-band-medium',
  HIGH: 'bg-band-high',
  CRITICAL: 'bg-band-critical',
}

export function BlendPage() {
  // The February readings are a reconstruction stored under offers-implied. The default
  // source is the live horizon series, which starts long after the exploit.
  const res = useKeelHistory(BLEND_USTRY_ID, { source: 'offers-implied' })

  return (
    <DashboardShell>
      <Section className="pt-16">
        <div className="text-[13px] text-faint">Case study</div>
        <h1 className="display mt-2 max-w-[20ch] text-[clamp(34px,4.6vw,56px)]">Would Keel have flagged USTRY before the Blend exploit?</h1>
        <p className="lede">
          On 22 February 2026 a thin USTRY market was pushed up about 100 times, and the price was used as collateral on Blend. This page replays Keel&apos;s stored readings for USTRY and marks the exploit day. It shows what the data says and does not claim more.
        </p>
      </Section>

      <Section>
        {(res.status === 'idle' || res.status === 'loading') && <Loading />}
        {res.status === 'error' && (
          <ApiError
            title={res.error.code === 'HISTORICAL_UNAVAILABLE' ? 'The historical replay is not available on this server yet.' : 'The case study could not be loaded.'}
            code={res.error.code}
            message={res.error.message}
          />
        )}
        {res.status === 'success' && res.data.body.points.length === 0 && (
          <Notice title="No stored readings for USTRY yet.">The replay appears here once the reconstruction is stored.</Notice>
        )}
        {res.status === 'success' && res.data.body.points.length > 0 && (() => {
          const pts = res.data.body.points
          const exploit = pts.filter((p) => p.ledgerClosedAt.startsWith(EXPLOIT_DAY))
          const firstCritical = pts.find((p) => p.band === 'CRITICAL')
          return (
            <>
              <div className="grid overflow-hidden rounded-lg border border-line bg-raised md:grid-cols-3">
                <Stat label="Readings" value={pts.length} note={`from ${formatUtc(pts[0].ledgerClosedAt)}`} />
                <Stat label="First CRITICAL reading" value={firstCritical ? formatUtc(firstCritical.ledgerClosedAt) : 'none'} note={firstCritical ? `ledger ${firstCritical.ledgerSeq}` : undefined} mono={false} />
                <Stat label="Exploit day" value="22 Feb 2026" note={`${exploit.length} reading${exploit.length === 1 ? '' : 's'} on this day`} mono={false} />
              </div>

              <div className="mt-6 flex h-11 w-full overflow-hidden rounded-lg border border-line" role="img" aria-label={`Band over ${pts.length} readings`}>
                {pts.map((p) => (
                  <div key={p.ledgerSeq} title={`${p.band ?? 'no band'}, ${formatUtc(p.ledgerClosedAt)}`} className={`h-full min-w-[2px] flex-1 ${p.band ? BAND_VAR[p.band] : 'bg-line-strong'}`} />
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as Band[]).map((b) => <BandMark key={b} band={b} />)}
              </div>

              <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-raised">
                <table className="w-full min-w-[760px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-[13px] text-faint">
                      <th className="px-4 py-3 font-normal">Closed</th>
                      <th className="px-4 py-3 text-right font-normal">Ledger</th>
                      <th className="px-4 py-3 font-normal">Band</th>
                      <th className="px-4 py-3 text-right font-normal">Mid price</th>
                      <th className="px-4 py-3 text-right font-normal">Cost to move 50%</th>
                      <th className="px-4 py-3 text-right font-normal">C_max</th>
                      <th className="px-4 py-3 font-normal">Flags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pts.map((p) => {
                      const isExploit = p.ledgerClosedAt.startsWith(EXPLOIT_DAY)
                      return (
                        <tr key={p.ledgerSeq} className={`border-t border-line ${isExploit ? 'bg-band-critical/5' : ''}`}>
                          <td className="px-4 py-3">
                            {formatUtc(p.ledgerClosedAt)}
                            {isExploit && <div className="text-xs text-faint">exploit day</div>}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">{p.ledgerSeq}</td>
                          <td className="px-4 py-3">{p.band ? <BandMark band={p.band} /> : <span className="text-faint">none</span>}</td>
                          <td className="px-4 py-3 text-right font-mono"><Amount value={p.midPrice} /></td>
                          <td className="px-4 py-3 text-right font-mono"><Amount value={p.manipulationCost50Pct} /></td>
                          <td className="px-4 py-3 text-right font-mono">
                            {p.maxSafeCollateral === null || p.maxSafeCollateral === undefined ? <span className="text-faint">not measurable</span> : <Amount value={p.maxSafeCollateral} />}
                          </td>
                          <td className="px-4 py-3"><Flags flags={p.flags ?? []} /></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )
        })()}

        {res.status === 'success' && res.data.body.gaps.map((g) => (
          <div key={`${g.from}-${g.to}`} className="mt-4">
            <Notice title={`No readings between ledgers ${g.from} and ${g.to}`}>{g.reason}</Notice>
          </div>
        ))}

        {res.status === 'success' && (
          <div className="mt-4">
            <Provenance ledger={res.data.body.to} methodology={res.data.body.methodologyVersion} extra={<span>Source {res.data.body.dataSource}</span>} />
          </div>
        )}
      </Section>
    </DashboardShell>
  )
}
