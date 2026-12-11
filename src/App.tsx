import { Audience } from '@/components/landing/Audience'
import { Bands } from '@/components/landing/Bands'
import { Checked } from '@/components/landing/Checked'
import { Closing, Nav } from '@/components/landing/Chrome'
import { Hero } from '@/components/landing/Hero'
import { Story } from '@/components/landing/Story'
import { WaysIn } from '@/components/landing/WaysIn'
import { AssetsPage } from '@/components/dashboard/AssetsPage'
import { AssetDetailPage } from '@/components/dashboard/AssetDetailPage'
import { ExposuresPage } from '@/components/dashboard/ExposuresPage'
import { BlendPage } from '@/components/dashboard/BlendPage'
import { FeedPage } from '@/components/dashboard/FeedPage'
import { MethodologyPage } from '@/components/dashboard/MethodologyPage'
import { McpPage } from '@/components/dashboard/McpPage'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { assetsMeta, ustryReading, xlmHistory, xlmReading } from '@/lib/fixtures'
import { useLocation } from '@/lib/router'

// Each section has its own boundary, so a failure in one (for example, WebGL being
// unavailable for the hero) cannot blank the rest of the page.
function Landing() {
  return (
    <div id="top">
      <Nav />
      <main className="frame">
        <ErrorBoundary label="The hero could not be shown here."><Hero reading={xlmReading} /></ErrorBoundary>
        <ErrorBoundary><Story deep={xlmReading} thin={ustryReading} limitsFrom={ustryReading} /></ErrorBoundary>
        <ErrorBoundary><Bands reading={xlmReading} history={xlmHistory} /></ErrorBoundary>
        <ErrorBoundary><Checked /></ErrorBoundary>
        <ErrorBoundary><Audience /></ErrorBoundary>
        <ErrorBoundary><WaysIn assetCount={assetsMeta.total} /></ErrorBoundary>
        <ErrorBoundary><Closing reading={xlmReading} /></ErrorBoundary>
      </main>
    </div>
  )
}

/** The dashboard routes. The landing page stays at "/". */
export default function App() {
  const { pathname } = useLocation()

  let page = <Landing />
  if (pathname === '/assets') page = <AssetsPage />
  else if (pathname.startsWith('/assets/')) {
    page = <AssetDetailPage assetId={decodeURIComponent(pathname.slice('/assets/'.length))} />
  } else if (pathname === '/exposures') page = <ExposuresPage />
  else if (pathname === '/blend') page = <BlendPage />
  else if (pathname === '/feed') page = <FeedPage />
  else if (pathname === '/methodology') page = <MethodologyPage />
  else if (pathname === '/mcp') page = <McpPage />

  // Keyed by path, so a failed page does not stay failed after navigating away.
  return <ErrorBoundary key={pathname} label="This page could not be shown.">{page}</ErrorBoundary>
}
