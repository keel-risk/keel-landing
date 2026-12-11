import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@/lib/api/client'
import type { KeelResponse } from '@/lib/api/types'

export type KeelState<T> =
  | { status: 'idle'; data: undefined; error: undefined }
  | { status: 'loading'; data: undefined; error: undefined }
  | { status: 'success'; data: KeelResponse<T>; error: undefined }
  | { status: 'error'; data: undefined; error: ApiError }

export type KeelRequest<T> = KeelState<T> & { refetch: () => void }

type Settled<T> = Extract<KeelState<T>, { status: 'success' | 'error' }>

const IDLE = { status: 'idle', data: undefined, error: undefined } as const
const LOADING = { status: 'loading', data: undefined, error: undefined } as const

/**
 * Runs `run` whenever `key` changes, and aborts the request in flight on unmount
 * or on the next key. `key` must change whenever anything `run` reads changes;
 * pass null to stay idle (e.g. no asset selected yet).
 */
export function useKeelRequest<T>(key: string | null, run: (signal: AbortSignal) => Promise<KeelResponse<T>>): KeelRequest<T> {
  const [attempt, setAttempt] = useState(0)
  // A settled result remembers the request it answers, so a newer key or a
  // refetch reads as loading until its own result arrives.
  const [settled, setSettled] = useState<{ request: string; state: Settled<T> } | null>(null)
  const request = key === null ? null : `${attempt} ${key}`

  useEffect(() => {
    if (request === null) return
    const controller = new AbortController()
    run(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSettled({ request, state: { status: 'success', data, error: undefined } })
      },
      (err: unknown) => {
        if (controller.signal.aborted) return
        const error =
          err instanceof ApiError
            ? err
            : new ApiError({ code: 'UNEXPECTED_RESPONSE', message: err instanceof Error ? err.message : String(err), status: null })
        setSettled({ request, state: { status: 'error', data: undefined, error } })
      },
    )
    return () => controller.abort()
    // `run` is a fresh closure every render; `request` stands for everything it reads.
  }, [request]) // eslint-disable-line react-hooks/exhaustive-deps

  const refetch = useCallback(() => setAttempt((n) => n + 1), [])
  const state: KeelState<T> = request === null ? IDLE : settled?.request === request ? settled.state : LOADING
  return { ...state, refetch }
}
