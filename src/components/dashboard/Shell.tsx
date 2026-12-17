// Frame for the dashboard pages: a left sidebar with the dashboard's own pages, and the
// content beside it. No account or login UI, because there is none.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { fmtAmount, fmtAmountShort } from '@/lib/dashboard-format'
import { Link, useLocation } from '@/lib/router'
import { cn } from '@/lib/utils'
import { DASHBOARD_PAGES } from './pages'

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-ground md:flex">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <main>{children}</main>
        <footer className="border-t border-line px-[max(4vw,16px)] py-8 text-sm text-soft">
          <p>Keel reports liquidity. The lender decides. Not an oracle. Not investment advice.</p>
          <p className="mt-2 text-faint">
            Thresholds are chosen, not yet calibrated against past incidents. Keel is read only and makes no production SLA.
          </p>
        </footer>
      </div>
    </div>
  )
}

function Sidebar() {
  const { pathname } = useLocation()
  return (
    <aside className="border-b border-line md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-b-0 md:border-r">
      <div className="flex h-full flex-col gap-6 px-4 py-5 md:py-6">
        <Link to="/" className="flex items-center gap-2 px-2 text-[19px] font-semibold tracking-[-0.04em] hover:no-underline">
          <img src="/favicon.svg" alt="" width={24} height={24} className="size-6" />
          Keel
        </Link>

        <nav aria-label="Dashboard" className="flex flex-wrap gap-1 md:flex-col">
          {DASHBOARD_PAGES.map((p) => {
            const active = pathname === p.to || (p.to === '/assets' && pathname.startsWith('/assets/'))
            return (
              <Link
                key={p.to}
                to={p.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm hover:bg-white/5 hover:text-ink hover:no-underline',
                  active ? 'bg-white/[0.06] text-ink' : 'text-soft',
                )}
              >
                {p.label}
              </Link>
            )
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-3 px-2">
          <Link to="/" className="text-sm text-faint hover:text-ink">← Back to Keel</Link>
        </div>
      </div>
    </aside>
  )
}

export function Section({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('border-t border-line px-[max(4vw,16px)] py-12 first:border-t-0', className)}>{children}</section>
}

export function Notice({ title, children, tone = 'neutral' }: { title: string; children?: ReactNode; tone?: 'neutral' | 'warn' }) {
  return (
    <div role="status" className={cn('rounded-lg border bg-raised p-5', tone === 'warn' ? 'border-band-medium/40' : 'border-line-strong')}>
      <div className="font-medium">{title}</div>
      {children && <div className="mt-1.5 text-sm text-soft">{children}</div>}
    </div>
  )
}

export function Flags({ flags, className }: { flags: string[]; className?: string }) {
  if (flags.length === 0) return <span className="text-faint">none</span>
  return (
    <span className={cn('inline-flex flex-wrap gap-1.5', className)}>
      {flags.map((f) => (
        <code key={f} className="rounded-md border border-line-strong px-2 py-0.5 font-mono text-xs text-soft">{f}</code>
      ))}
    </span>
  )
}

/**
 * A decimal from the API, rounded to read (fmtAmountShort). Hovering or focusing it
 * shows the exact figure in its place, until the pointer leaves. Null reads "not
 * measurable", never zero. `unit` follows the number, e.g. "%".
 */
export function Amount({ value, unit = '' }: { value: string | null | undefined; unit?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [exactAt, setExactAt] = useState<CSSProperties | null>(null)

  // The exact figure is positioned against the viewport, so it goes stale on scroll.
  useEffect(() => {
    if (!exactAt) return
    const hide = () => setExactAt(null)
    window.addEventListener('scroll', hide, { capture: true, passive: true })
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, { capture: true })
      window.removeEventListener('resize', hide)
    }
  }, [exactAt])

  if (value === null || value === undefined) return <span className="text-faint">not measurable</span>
  const short = fmtAmountShort(value) + unit
  const exact = fmtAmount(value) + unit
  if (short === exact) return <span className="whitespace-nowrap tabular-nums">{short}</span>

  // Drawn over the short figure in a portal, because every table and tile row here
  // clips its overflow, and the exact figure is often wider than its cell. It takes
  // the short figure's font and box, and grows away from the side the text is
  // aligned to, so the number reads as expanding in place.
  const show = () => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    const pad = 6
    const fromRight = cs.textAlign === 'right' || cs.textAlign === 'end'
    setExactAt({
      top: r.top - pad / 2,
      ...(fromRight
        ? { right: window.innerWidth - r.right - pad, maxWidth: r.right - 8 }
        : { left: r.left - pad, maxWidth: window.innerWidth - r.left - 8 }),
      padding: `${pad / 2}px ${pad}px`,
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      letterSpacing: cs.letterSpacing,
      lineHeight: `${r.height}px`,
    })
  }
  const hide = () => setExactAt(null)

  return (
    <span
      ref={ref}
      tabIndex={0}
      aria-label={exact}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      className="cursor-help whitespace-nowrap tabular-nums underline decoration-white/25 decoration-dotted underline-offset-4 outline-none focus-visible:decoration-ink"
    >
      {short}
      {exactAt &&
        createPortal(
          <span
            aria-hidden="true"
            style={exactAt}
            className="pointer-events-none fixed z-50 break-all rounded-md bg-sunk text-ink tabular-nums"
          >
            {exact}
          </span>,
          document.body,
        )}
    </span>
  )
}

export function Stat({ label, value, note, mono = true }: { label: string; value: ReactNode; note?: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0 border-r border-line px-5 py-4 last:border-r-0">
      <div className="text-[13px] text-faint">{label}</div>
      {/* truncate: a tile never spills into its neighbour, whatever the value's length. */}
      <div className={cn('mt-1.5 truncate text-2xl font-medium tracking-tight', mono && 'font-mono tabular-nums')}>{value}</div>
      {note && <div className="mt-1 text-xs text-faint">{note}</div>}
    </div>
  )
}

/** Placeholder bars that keep the page's shape while the API answers. */
export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" className="space-y-3 py-1">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn('h-4 animate-pulse rounded bg-white/[0.06]', i % 3 === 2 ? 'w-2/5' : 'w-full')} />
      ))}
    </div>
  )
}

/** Placeholder for a table, with the same columns, while its rows load. */
export function TableSkeleton({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  const grid = { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }
  return (
    <div role="status" className="overflow-x-auto rounded-lg border border-line bg-raised">
      <span className="sr-only">Loading</span>
      <div className="grid gap-4 px-4 py-3" style={grid}>
        {Array.from({ length: cols }, (_, c) => (
          <div key={c} className="h-3 w-14 animate-pulse rounded bg-white/[0.06]" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="grid gap-4 border-t border-line px-4 py-4" style={grid}>
          {Array.from({ length: cols }, (_, c) => (
            <div key={c} className="h-3.5 animate-pulse rounded bg-white/[0.06]" style={{ width: `${55 + ((r * 7 + c * 13) % 35)}%` }} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** Turns an API error into a plain notice, without guessing at the cause. */
export function ApiError({ code, message, title }: { code: string; message: string; title: string }) {
  return (
    <Notice title={title} tone="warn">
      {message} <span className="font-mono text-xs text-faint">{code}</span>
    </Notice>
  )
}
