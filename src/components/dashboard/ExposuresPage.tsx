import { Provenance } from '@/components/landing/primitives'
import { keelApi } from '@/lib/keel-api'
import { VERDICT_COPY, fmtAmount } from '@/lib/dashboard-format'
import { useKeelApi } from '@/hooks/useKeelApi'
import { ApiError, DashboardShell, Loading, Notice, Section } from './Shell'

export function ExposuresPage() {
  const res = useKeelApi(() => keelApi.exposures(), 'exposures')

  return (
    <DashboardShell>
      <Section className="pt-16">
        <h1 className="display max-w-[18ch] text-[clamp(34px,4.6vw,56px)]">
          See what lending pools hold, next to the depth behind it.
        </h1>
        <p className="lede">
          Every Blend reserve, its supplied collateral, and Keel&apos;s figure for the same asset. Supplied amounts are an upper bound: a pool keeps one supply figure that can include collateral no user has enabled.
        </p>
      </Section>

      <Section>
        {res.state === 'loading' && <Loading />}
        {res.state === 'done' && !res.result.ok && (
          <ApiError title="Lending exposure could not be loaded." code={res.result.code} message={res.result.message} />
        )}
        {res.state === 'done' && res.result.ok && res.result.data.items.length === 0 && (
          <Notice title="No Blend reserves are indexed yet.">The exposure map fills in once Keel reads the Blend pool factory.</Notice>
        )}
        {res.state === 'done' && res.result.ok && res.result.data.items.length > 0 && (
          <>
            <div className="overflow-x-auto rounded-lg border border-line bg-raised">
              <table className="w-full min-w-[880px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-faint">
                    <th className="px-4 py-3 font-normal">Reserve</th>
                    <th className="px-4 py-3 font-normal">Coverage</th>
                    <th className="px-4 py-3 text-right font-normal">Supplied (upper bound)</th>
                    <th className="px-4 py-3 text-right font-normal">Value in USDC</th>
                    <th className="px-4 py-3 text-right font-normal">Keel C_max</th>
                    <th className="px-4 py-3 font-normal">Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {res.result.data.items.map((r) => {
                    const pools = r.pools ?? []
                    return (
                      <tr key={r.contractAddress + (r.asset?.code ?? '')} className="border-t border-line align-top">
                        <td className="px-4 py-3">
                          {r.asset ? <strong>{r.asset.code}</strong> : <span className="text-faint">unlisted asset</span>}
                          <div className="mt-0.5 font-mono text-[11px] text-faint">
                            {r.contractAddress.slice(0, 4)}…{r.contractAddress.slice(-4)} · {pools.length} pool{pools.length === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs">{r.coverage}</span>
                          {r.coverage !== 'MONITORED' && <div className="text-xs text-faint">no comparison made, not an error</div>}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">{fmtAmount(r.suppliedUnits)}</td>
                        <td className="px-4 py-3 text-right font-mono">{r.exposureUsdc === null ? <span className="text-faint">no price</span> : fmtAmount(r.exposureUsdc)}</td>
                        <td className="px-4 py-3 text-right font-mono">
                          {r.maxSafeCollateral === undefined ? <span className="text-faint">n/a</span> : r.maxSafeCollateral === null ? <span className="text-faint">not measurable</span> : fmtAmount(r.maxSafeCollateral)}
                        </td>
                        <td className="max-w-[280px] px-4 py-3">
                          {r.verdict ? (
                            <>
                              <span className="font-mono text-xs">{r.verdict}</span>
                              <div className="text-[13px] text-soft">{VERDICT_COPY[r.verdict]}</div>
                            </>
                          ) : <span className="text-faint">none</span>}
                          {(r.caveats ?? []).map((c) => (
                            <div key={c.code} className="mt-1 text-xs text-faint">{c.text}</div>
                          ))}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4">
              <Provenance ledger={res.result.data.items[0]?.ledgerSeq} methodology={res.result.data.items[0]?.methodologyVersion ?? 'none'} />
            </div>
          </>
        )}
      </Section>
    </DashboardShell>
  )
}
