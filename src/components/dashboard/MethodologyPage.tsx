import { Provenance } from '@/components/landing/primitives'
import { keelApi } from '@/lib/keel-api'
import { fmtAmount } from '@/lib/dashboard-format'
import { useKeelApi } from '@/hooks/useKeelApi'
import { ApiError, DashboardShell, Loading, Notice, Section } from './Shell'

export function MethodologyPage() {
  const res = useKeelApi(() => keelApi.methodology(), 'methodology')

  return (
    <DashboardShell>
      <Section className="pt-16">
        <h1 className="display max-w-[18ch] text-[clamp(34px,4.6vw,56px)]">The thresholds, and how sure we are of them.</h1>
        <p className="lede">Every threshold is read from the API. Nothing on this page is hardcoded.</p>
      </Section>

      <Section>
        {res.state === 'loading' && <Loading />}
        {res.state === 'done' && !res.result.ok && <ApiError title="The methodology could not be loaded." code={res.result.code} message={res.result.message} />}
        {res.state === 'done' && res.result.ok && (
          <>
            <Notice title={res.result.data.calibrated ? 'Calibrated' : 'Chosen, not calibrated'} tone="warn">
              {res.result.data.calibrationNote}
            </Notice>

            <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-raised">
              <table className="w-full min-w-[520px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-faint">
                    <th className="px-4 py-3 font-normal">Threshold</th>
                    <th className="px-4 py-3 text-right font-normal">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(res.result.data.thresholds).map(([k, v]) => (
                    <tr key={k} className="border-t border-line">
                      <td className="px-4 py-3 font-mono text-[13px]">{k}</td>
                      <td className="px-4 py-3 text-right font-mono">{typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? fmtAmount(v) : String(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-4">
              <a href={res.result.data.documentUrl} className="text-soft underline decoration-white/30 underline-offset-4 hover:text-ink">Read the full methodology document</a>
            </p>
            <div className="mt-3">
              <Provenance ledger={null} methodology={res.result.data.version} />
            </div>
          </>
        )}
      </Section>
    </DashboardShell>
  )
}
