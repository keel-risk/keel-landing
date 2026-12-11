// A small router. The app has a handful of routes and no nested layouts, so a
// dependency would add more than it saves. It listens to back and forward, too.
import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react'

function location_(): string {
  return window.location.pathname + window.location.search
}

/** The current path and query, and re-renders on every navigate() or back/forward. */
export function useLocation(): { pathname: string; params: URLSearchParams } {
  const [loc, setLoc] = useState(location_)
  useEffect(() => {
    const onChange = () => setLoc(location_())
    window.addEventListener('popstate', onChange)
    return () => window.removeEventListener('popstate', onChange)
  }, [])
  const q = loc.indexOf('?')
  const pathname = (q >= 0 ? loc.slice(0, q) : loc).replace(/\/+$/, '') || '/'
  return { pathname, params: new URLSearchParams(q >= 0 ? loc.slice(q) : '') }
}

/** Pushes a URL without reloading. */
export function navigate(to: string) {
  if (to === location_()) return
  window.history.pushState({}, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo({ top: 0 })
}

export function Link({ to, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  function handle(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e)
    // Let the browser handle modified clicks and new tabs as usual.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(to)
  }
  return <a href={to} onClick={handle} {...rest} />
}
