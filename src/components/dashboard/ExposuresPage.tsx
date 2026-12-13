import { Provenance } from '@/components/landing/primitives'
import { VERDICT_COPY, fmtAmount, fmtAmountShort } from '@/lib/dashboard-format'
import { useKeelExposures } from '@/hooks/useKeelApi'
import { ApiError, DashboardShell, Loading, Notice, Section } from './Shell'

export function ExposuresPage() {
  const res = useKeelExposures()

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
        {(res.status === 'idle' || res.status === 'loading') && <Loading />}
        {res.status === 'error' && (
          <ApiError title="Lending exposure could not be loaded." code={res.error.code} message={res.error.message} />
        )}
        {res.status === 'success' && res.data.body.items.length === 0 && (
          <Notice title="No Blend reserves are indexed yet.">The exposure map fills in once Keel reads the Blend pool factory.</Notice>
        )}
        {res.status === 'success' && res.data.body.items.length > 0 && (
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
                  {res.data.body.items.map((r) => {
                    const pools = r.pools ?? []
                    // Only a MONITORED row carries C_max, a verdict and caveats.
                    const m = r.coverage === 'MONITORED' ? r : null
                    const caveats = m?.caveats ?? []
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
                        {/* Rounded to read; the exact figure the API sent is the title. */}
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono" title={fmtAmount(r.suppliedUnits)}>{fmtAmountShort(r.suppliedUnits)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono" title={r.exposureUsdc === null ? undefined : fmtAmount(r.exposureUsdc)}>
                          {r.exposureUsdc === null ? <span className="text-faint">no price</span> : fmtAmountShort(r.exposureUsdc)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono" title={m?.maxSafeCollateral ? fmtAmount(m.maxSafeCollateral) : undefined}>
                          {m === null ? <span className="text-faint">n/a</span> : m.maxSafeCollateral === null ? <span className="text-faint">not measurable</span> : fmtAmountShort(m.maxSafeCollateral)}
                        </td>
                        <td className="max-w-[280px] px-4 py-3">
                          {m ? (
                            <>
                              <span className="font-mono text-xs">{m.verdict}</span>
                              <div className="text-[13px] text-soft">{VERDICT_COPY[m.verdict]}</div>
                            </>
                          ) : <span className="text-faint">none</span>}
                          {/* Folded: every row carries the same long caveats, and open they made each row several times taller. */}
                          {caveats.length > 0 && (
                            <details className="mt-1 text-xs text-faint">
                              <summary className="cursor-pointer">{caveats.length} caveat{caveats.length === 1 ? '' : 's'}</summary>
                              {caveats.map((c) => (
                                <div key={c.code} className="mt-1">{c.text}</div>
                              ))}
                            </details>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4">
              <Provenance ledger={res.data.body.items[0]?.ledgerSeq} methodology={res.data.body.items[0]?.methodologyVersion ?? 'none'} />
            </div>
          </>
        )}
      </Section>
    </DashboardShell>
  )
}
