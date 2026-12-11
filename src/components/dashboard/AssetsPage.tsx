import { useState } from 'react'
import { BandMark, Provenance } from '@/components/landing/primitives'
import { Link, navigate, useLocation } from '@/lib/router'
import { keelApi, type AssetListItem, type Band } from '@/lib/keel-api'
import { assetId, BAND_ORDER, FLAG_COPY, fmtAmount } from '@/lib/dashboard-format'
import { useKeelApi } from '@/hooks/useKeelApi'
import { ApiError, DashboardShell, Flags, Notice, Section, TableSkeleton } from './Shell'

const PAGE_SIZE = 25
/** The API caps one page at 200. Keel monitors fewer assets than that, so one request holds the list. */
const FETCH_LIMIT = 200
const BANDS = BAND_ORDER as string[]
const FLAGS = Object.keys(FLAG_COPY)

export function AssetsPage() {
  const { params } = useLocation()
  const bandRaw = params.get('band')
  const band = bandRaw && BANDS.includes(bandRaw) ? (bandRaw as Band) : undefined
  const flagRaw = params.get('flag')
  const flag = flagRaw && FLAGS.includes(flagRaw) ? flagRaw : undefined
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)

  // The search text stays on the page only. Band, flag and page live in the URL, so Back works.
  const [query, setQuery] = useState('')

  const res = useKeelApi(() => keelApi.assets({ limit: FETCH_LIMIT, offset: 0 }), 'assets|all')
  const all = res.state === 'done' && res.result.ok ? res.result.data : null

  const filtered = all ? all.items.filter((it) => matches(it, query, band, flag)) : []
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const start = (current - 1) * PAGE_SIZE
  const slice = filtered.slice(start, start + PAGE_SIZE)
  const filtersOn = Boolean(band || flag || query.trim())

  const href = (p: { band?: Band; flag?: string; page?: number }) => {
    const q = new URLSearchParams()
    if (p.band) q.set('band', p.band)
    if (p.flag) q.set('flag', p.flag)
    if (p.page && p.page > 1) q.set('page', String(p.page))
    const s = q.toString()
    return s ? `/assets?${s}` : '/assets'
  }

  return (
    <DashboardShell>
      <Section className="pt-16">
        <h1 className="display max-w-[16ch] text-[clamp(36px,5vw,60px)]">How much can each asset safely carry?</h1>
        <p className="mt-4 max-w-[62ch] text-[17px] text-soft">
          Keel measures the trading depth behind every monitored Stellar asset. A price is only as trustworthy as the market standing behind it.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-2" aria-label="Filter by band">
          <Link to={href({ flag })} className={chip(!band)}>All</Link>
          {BAND_ORDER.map((b) => (
            <Link key={b} to={href({ band: b, flag })} className={chip(band === b)}>
              <BandMark band={b} />
            </Link>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search code or issuer"
            aria-label="Search assets"
            className="h-9 w-full rounded-full border border-line-strong bg-raised px-4 text-sm text-ink placeholder:text-faint focus:border-ink focus:outline-none sm:w-72"
          />
          <select
            value={flag ?? ''}
            onChange={(e) => navigate(href({ band, flag: e.target.value || undefined }))}
            aria-label="Filter by flag"
            className="h-9 w-full rounded-full border border-line-strong bg-raised px-4 text-sm text-ink focus:border-ink focus:outline-none sm:w-64"
          >
            <option value="">Any flag</option>
            {FLAGS.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          {filtersOn && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                navigate('/assets')
              }}
              className={pagerButton}
            >
              Clear filters
            </button>
          )}
        </div>
      </Section>

      <Section>
        {res.state === 'loading' && <TableSkeleton rows={8} cols={5} />}
        {res.state === 'done' && !res.result.ok && (
          <ApiError
            title={res.result.code === 'UNREACHABLE' ? 'The Keel API is not reachable.' : 'The asset list could not be loaded.'}
            code={res.result.code}
            message={res.result.message}
          />
        )}
        {all && all.items.length === 0 && (
          <Notice title="No assets to show yet.">
            The API has no computed metrics yet. A scan must finish before assets appear.
          </Notice>
        )}
        {all && all.items.length > 0 && filtered.length === 0 && (
          <Notice title="No asset matches these filters.">
            Try a shorter search, or clear the filters. {all.items.length} assets are monitored in total.
          </Notice>
        )}
        {all && filtered.length > 0 && (
          <AssetTable
            items={slice}
            first={start + 1}
            shown={filtered.length}
            total={all.items.length}
            methodology={all.methodologyVersion}
            prev={current > 1 ? href({ band, flag, page: current - 1 }) : null}
            next={current < pages ? href({ band, flag, page: current + 1 }) : null}
          />
        )}
      </Section>
    </DashboardShell>
  )
}

/** Search reads the code and issuer of both sides of the pair, without caring about case. */
function matches(it: AssetListItem, query: string, band?: Band, flag?: string): boolean {
  if (band && it.band !== band) return false
  if (flag && !it.flags.includes(flag)) return false
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return [it.asset.code, it.quote.code, it.asset.issuer ?? ''].some((s) => s.toLowerCase().includes(needle))
}

const pagerButton =
  'h-9 rounded-full border border-line-strong px-4 text-sm text-ink hover:bg-white/5'

function chip(on: boolean): string {
  return `rounded-full border px-3.5 py-1.5 text-sm hover:no-underline ${
    on ? 'border-ink bg-ink text-ground' : 'border-line-strong text-soft hover:text-ink'
  }`
}

function AssetTable({ items, first, shown, total, methodology, prev, next }: {
  items: AssetListItem[]
  first: number
  shown: number
  total: number
  methodology: string
  prev: string | null
  next: string | null
}) {
  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-line bg-raised">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-[13px] text-faint">
              <th className="px-4 py-3 font-normal">Asset</th>
              <th className="px-4 py-3 font-normal">Band</th>
              <th className="px-4 py-3 font-normal">Flags triggered</th>
              <th className="px-4 py-3 text-right font-normal">Depth ±5% (buy)</th>
              <th className="px-4 py-3 text-right font-normal">C_max</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const id = assetId(it.asset)
              return (
                <tr key={`${id}|${assetId(it.quote)}`} className="border-t border-line align-top">
                  <td className="px-4 py-3">
                    <Link to={`/assets/${encodeURIComponent(id)}`} className="hover:underline">
                      <strong>{it.asset.code}</strong> <span className="text-faint">/ {it.quote.code}</span>
                    </Link>
                    {it.asset.issuer && <div className="mt-0.5 font-mono text-[11px] text-faint">{it.asset.issuer.slice(0, 4)}…{it.asset.issuer.slice(-4)}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <BandMark band={it.band} />
                    {it.bandConfidence === 'partial' && <div className="text-xs text-faint">partial confidence</div>}
                  </td>
                  <td className="px-4 py-3"><Flags flags={it.flags} /></td>
                  <td className="px-4 py-3 text-right font-mono">{fmtAmount(it.depth5PctBuySide)}</td>
                  <td className="px-4 py-3 text-right font-mono">
                    {it.maxSafeCollateral === null ? <span className="text-faint">not measurable</span> : fmtAmount(it.maxSafeCollateral)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-faint">
          <span>
            {first} to {first + items.length - 1} of {shown}
            {shown !== total && <> (filtered from {total})</>}
          </span>
          <span className="flex gap-2">
            {prev && <button type="button" onClick={() => navigate(prev)} className={pagerButton}>Previous</button>}
            {next && <button type="button" onClick={() => navigate(next)} className={pagerButton}>Next</button>}
          </span>
        </div>
      </div>
      <p className="mt-3 text-[13px] text-faint">
        The band is the worst triggered flag. Every flag is listed, so you can apply your own policy. &quot;not measurable&quot; means Keel could not compute a figure. It is not zero.
      </p>
      <div className="mt-4">
        <Provenance ledger={items[0]?.ledgerSeq} methodology={methodology} />
      </div>
    </>
  )
}
