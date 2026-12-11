import { useEffect, useState } from 'react'
import type { ApiResult } from '@/lib/keel-api'

export type Loadable<T> = { state: 'loading' } | { state: 'done'; result: ApiResult<T> }

/**
 * Successful responses, kept for the rest of the session. Going back to a page shows
 * the last good answer at once, and the request runs again behind it to refresh it.
 * Errors are not kept, so a failed request is tried again on the next visit.
 */
const cache = new Map<string, ApiResult<unknown>>()

/**
 * Runs a Keel API call when its key changes. Stale responses are dropped, so a
 * slow earlier request cannot overwrite a newer one.
 */
export function useKeelApi<T>(run: () => Promise<ApiResult<T>>, key: string): Loadable<T> {
  const [loaded, setLoaded] = useState<{ key: string; result: ApiResult<T> } | null>(null)

  useEffect(() => {
    let live = true
    run().then((result) => {
      if (result.ok) cache.set(key, result)
      if (live) setLoaded({ key, result })
    })
    return () => {
      live = false
    }
    // run is recreated each render, so the key is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (loaded && loaded.key === key) return { state: 'done', result: loaded.result }
  const cached = cache.get(key) as ApiResult<T> | undefined
  if (cached) return { state: 'done', result: cached }
  return { state: 'loading' }
}
