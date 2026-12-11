import { Provenance } from '@/components/landing/primitives'
import { fmtAmount } from '@/lib/dashboard-format'
import { useKeelMethodology } from '@/hooks/useKeelApi'
import { ApiError, DashboardShell, Loading, Notice, Section } from './Shell'

export function MethodologyPage() {
  const res = useKeelMethodology()

  return (
    <DashboardShell>
      <Section className="pt-16">
        <h1 className="display max-w-[18ch] text-[clamp(34px,4.6vw,56px)]">The thresholds, and how sure we are of them.</h1>
        <p className="lede">Every threshold is read from the API. Nothing on this page is hardcoded.</p>
      </Section>

      <Section>
        {(res.status === 'idle' || res.status === 'loading') && <Loading />}
        {res.status === 'error' && <ApiError title="The methodology could not be loaded." code={res.error.code} message={res.error.message} />}
        {res.status === 'success' && (
          <>
            <Notice title={res.data.body.calibrated ? 'Calibrated' : 'Chosen, not calibrated'} tone="warn">
              {res.data.body.calibrationNote}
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
                  {Object.entries(res.data.body.thresholds).map(([k, v]) => (
                    <tr key={k} className="border-t border-line">
                      <td className="px-4 py-3 font-mono text-[13px]">{k}</td>
                      <td className="px-4 py-3 text-right font-mono">{typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? fmtAmount(v) : String(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-4">
              <a href={res.data.body.documentUrl} className="text-soft underline decoration-white/30 underline-offset-4 hover:text-ink">Read the full methodology document</a>
            </p>
            <div className="mt-3">
              <Provenance ledger={null} methodology={res.data.body.version} />
            </div>
          </>
        )}
      </Section>
    </DashboardShell>
  )
}
