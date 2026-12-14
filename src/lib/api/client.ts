// A small typed client for the Keel API. One function per endpoint, all GET.
// Bodies are returned exactly as sent: no field is parsed, rounded or reshaped.
import type {
  ApiErrorCode,
  AssetListResponse,
  AssetRisk,
  AssetsQuery,
  DepthQuery,
  ExposureResponse,
  Health,
  HistoryQuery,
  HistoryResponse,
  KeelHeaders,
  KeelResponse,
  Methodology,
  SignalEvent,
} from './types'

export const API_BASE = (import.meta.env.VITE_KEEL_API_BASE || '/v1').replace(/\/+$/, '')
export const API_MOCK = import.meta.env.VITE_KEEL_API_MOCK === '1'

/**
 * Codes the client adds for failures that carry no Keel error body: the request
 * never got a response (NETWORK), or the response was not a Keel response
 * (UNEXPECTED_RESPONSE, e.g. the dev proxy's 5xx while the backend is down).
 */
export type ClientErrorCode = 'NETWORK' | 'UNEXPECTED_RESPONSE'

export class ApiError extends Error {
  readonly code: ApiErrorCode | ClientErrorCode
  /** HTTP status, or null when no response arrived. */
  readonly status: number | null
  readonly detail: Record<string, unknown> | undefined
  /** Retry-After in seconds, sent with 429 RATE_LIMITED. */
  readonly retryAfterSeconds: number | null
  readonly headers: KeelHeaders | null

  constructor(init: {
    code: ApiErrorCode | ClientErrorCode
    message: string
    status: number | null
    detail?: Record<string, unknown>
    retryAfterSeconds?: number | null
    headers?: KeelHeaders | null
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.code = init.code
    this.status = init.status
    this.detail = init.detail
    this.retryAfterSeconds = init.retryAfterSeconds ?? null
    this.headers = init.headers ?? null
  }
}

type Query = Record<string, string | number | undefined>

/** How a request reaches a Response: the network, or the mock in ./mock. */
export type Transport = (path: string, query: URLSearchParams, signal?: AbortSignal) => Promise<Response>

const networkTransport: Transport = (path, query, signal) => {
  const qs = query.toString()
  return fetch(`${API_BASE}${path}${qs ? `?${qs}` : ''}`, { signal, headers: { Accept: 'application/json' } })
}

let transport: Promise<Transport> | undefined
function getTransport(): Promise<Transport> {
  // Vite inlines API_MOCK, so a build without mock mode drops the mock chunk.
  transport ??= API_MOCK ? import('./mock').then((m) => m.mockTransport) : Promise.resolve(networkTransport)
  return transport
}

const WHOLE = /^\d+$/

function readHeaders(h: Headers): KeelHeaders {
  const staleness = h.get('X-Keel-Staleness-Seconds')
  return {
    stalenessSeconds: staleness !== null && WHOLE.test(staleness) ? Number(staleness) : null,
    methodologyVersion: h.get('X-Keel-Methodology-Version'),
  }
}

function isErrorBody(v: unknown): v is { error: { code: ApiErrorCode; message: string; detail?: Record<string, unknown> } } {
  if (typeof v !== 'object' || v === null || !('error' in v)) return false
  const e = (v as { error: unknown }).error
  return typeof e === 'object' && e !== null && typeof (e as { code?: unknown }).code === 'string'
}

async function get<T>(path: string, query: Query = {}, signal?: AbortSignal): Promise<KeelResponse<T>> {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) if (v !== undefined) params.set(k, String(v))

  let res: Response
  try {
    res = await (await getTransport())(path, params, signal)
  } catch (err) {
    if (signal?.aborted) throw err
    throw new ApiError({ code: 'NETWORK', message: err instanceof Error ? err.message : String(err), status: null })
  }

  const headers = readHeaders(res.headers)
  let body: unknown
  try {
    body = await res.json()
  } catch (err) {
    if (signal?.aborted) throw err
    throw new ApiError({ code: 'UNEXPECTED_RESPONSE', message: `HTTP ${res.status}: the body is not JSON`, status: res.status, headers })
  }

  if (!res.ok) {
    if (isErrorBody(body)) {
      const retry = res.headers.get('Retry-After')
      throw new ApiError({
        code: body.error.code,
        message: body.error.message,
        detail: body.error.detail,
        status: res.status,
        retryAfterSeconds: retry !== null && WHOLE.test(retry) ? Number(retry) : null,
        headers,
      })
    }
    throw new ApiError({ code: 'UNEXPECTED_RESPONSE', message: `HTTP ${res.status} without a Keel error body`, status: res.status, headers })
  }

  return { body: body as T, headers, status: res.status }
}

/** `CODE:ISSUER` or `XLM`, encoded so the colon travels as %3A. */
const assetPath = (assetId: string) => `/asset/${encodeURIComponent(assetId)}`

export interface RequestOptions {
  signal?: AbortSignal
}

export function getHealth(opts: RequestOptions = {}) {
  return get<Health>('/health', {}, opts.signal)
}

export function getMethodology(opts: RequestOptions = {}) {
  return get<Methodology>('/methodology', {}, opts.signal)
}

export function listAssets(query: AssetsQuery = {}, opts: RequestOptions = {}) {
  return get<AssetListResponse>('/assets', { ...query }, opts.signal)
}

export function getExposures(opts: RequestOptions = {}) {
  return get<ExposureResponse>('/exposures', {}, opts.signal)
}

export function getAssetDepth(assetId: string, query: DepthQuery = {}, opts: RequestOptions = {}) {
  return get<AssetRisk>(`${assetPath(assetId)}/depth`, { ...query }, opts.signal)
}

export function getAssetHistory(assetId: string, query: HistoryQuery = {}, opts: RequestOptions = {}) {
  return get<HistoryResponse>(`${assetPath(assetId)}/history`, { ...query }, opts.signal)
}

const ATOM_NS = 'http://www.w3.org/2005/Atom'

/**
 * GET /feed.atom, newest first. Each entry's `content` is one SignalEvent as JSON
 * (the XML escaping undone by the parser), returned exactly as sent. The network
 * only: mock mode has no feed, so the page says so instead of calling this.
 */
export async function getSignalFeed(opts: RequestOptions = {}): Promise<KeelResponse<SignalEvent[]>> {
  const { signal } = opts
  let res: Response
  try {
    res = await fetch(`${API_BASE}/feed.atom`, { signal, headers: { Accept: 'application/atom+xml' } })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new ApiError({ code: 'NETWORK', message: err instanceof Error ? err.message : String(err), status: null })
  }

  const headers = readHeaders(res.headers)
  const text = await res.text()
  if (!res.ok) {
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      body = null
    }
    if (isErrorBody(body)) {
      const retry = res.headers.get('Retry-After')
      throw new ApiError({
        code: body.error.code,
        message: body.error.message,
        detail: body.error.detail,
        status: res.status,
        retryAfterSeconds: retry !== null && WHOLE.test(retry) ? Number(retry) : null,
        headers,
      })
    }
    throw new ApiError({ code: 'UNEXPECTED_RESPONSE', message: `HTTP ${res.status} without a Keel error body`, status: res.status, headers })
  }

  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new ApiError({ code: 'UNEXPECTED_RESPONSE', message: `HTTP ${res.status}: the body is not an Atom feed`, status: res.status, headers })
  }
  const events: SignalEvent[] = []
  for (const entry of Array.from(doc.getElementsByTagNameNS(ATOM_NS, 'entry'))) {
    const content = entry.getElementsByTagNameNS(ATOM_NS, 'content')[0]?.textContent
    if (!content) continue
    try {
      events.push(JSON.parse(content) as SignalEvent)
    } catch {
      throw new ApiError({ code: 'UNEXPECTED_RESPONSE', message: 'A feed entry does not hold a JSON event', status: res.status, headers })
    }
  }
  return { body: events, headers, status: res.status }
}

/** The identity the API accepts as assetId: `XLM`, or `CODE:ISSUER`. */
export function assetIdOf(asset: { code: string; issuer: string | null }): string {
  return asset.issuer === null ? asset.code : `${asset.code}:${asset.issuer}`
}
