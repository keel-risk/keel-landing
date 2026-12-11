import { DashboardShell, Notice, Section } from './Shell'

// The feed and the stream are served by the API. This page links to them. It does not
// read them, so live events are not shown here yet.
const API = (import.meta.env.VITE_KEEL_API_URL ?? '').replace(/\/+$/, '')

export function FeedPage() {
  return (
    <DashboardShell>
      <Section className="pt-16">
        <h1 className="display max-w-[18ch] text-[clamp(34px,4.6vw,56px)]">Hear about a band change without polling.</h1>
        <p className="lede">
          Keel publishes a band transition when an asset moves into a different band, and when it enters or leaves a collapsed state. No registration and no stored user data.
        </p>
      </Section>

      <Section>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-lg border border-line bg-raised p-6">
            <div className="text-[13px] text-faint">Feed</div>
            <h2 className="title mt-1.5 text-[22px]">Atom feed</h2>
            <p className="mt-2 text-sm text-soft">A standard feed reader or script can poll this. Each entry carries the ledger and methodology version it was computed at.</p>
            <a href={`${API}/feed.atom`} className="mt-5 inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[15px] font-medium hover:bg-white/5 hover:no-underline">Open feed.atom</a>
          </div>
          <div className="rounded-lg border border-line bg-raised p-6">
            <div className="text-[13px] text-faint">Stream</div>
            <h2 className="title mt-1.5 text-[22px]">Server-Sent Events</h2>
            <p className="mt-2 text-sm text-soft">Pushed as found. Reconnect with <code className="font-mono text-xs">Last-Event-ID</code> to resume. Five open streams per IP.</p>
            <a href={`${API}/stream`} className="mt-5 inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[15px] font-medium hover:bg-white/5 hover:no-underline">Open the stream</a>
          </div>
        </div>
        <div className="mt-4">
          <Notice title="Live events are not shown in this dashboard yet.">
            The feed and stream are linked above. Showing live events on this page needs a stream reader that is not built yet.
          </Notice>
        </div>
      </Section>
    </DashboardShell>
  )
}

