// Mock mode (VITE_KEEL_API_MOCK=1): answers every call from src/data/mocks/, which
// are verbatim copies of keel-backend/docs/api/mocks (`npm run mocks:sync`).
//
// The files are served unpatched. The mock only chooses which file answers and
// reproduces the API's 400s for bad parameters. Mock files carry no headers, so
// neither X-Keel header is sent and both read as null. Only loaded in mock mode.
import brokenBook from '@/data/mocks/asset-broken-book.json'
import healthy from '@/data/mocks/asset-healthy.json'
import historical from '@/data/mocks/asset-historical.json'
import assetList from '@/data/mocks/asset-list-mixed.json'
import noPrice from '@/data/mocks/asset-no-price.json'
import poolOnly from '@/data/mocks/asset-pool-only.json'
import exposures from '@/data/mocks/exposures-mixed.json'
import health from '@/data/mocks/health.json'
import collapseTimeline from '@/data/mocks/history-collapse-timeline.json'
import history from '@/data/mocks/history-ustry.json'
import methodology from '@/data/mocks/methodology.json'
import type { Transport } from './client'
import { BANDS, DATA_SOURCES, FLAGS, type ApiErrorCode } from './types'

const LATENCY_MS = 150
const MAX_LEDGER_SPAN = 1_555_200
// The contract's AssetId pattern.
const ASSET_ID = /^(XLM|[A-Za-z0-9]{1,12}(:|%3A)G[A-Z2-7]{55})$/

const idOf = (a: { code: string; issuer: string | null }) => (a.issuer === null ? a.code : `${a.code}:${a.issuer}`)

// Current readings, keyed by the asset each file itself names. asset-historical
// names the same asset as asset-no-price, so it answers only a `ledger` request.
const readings = new Map<string, unknown>([healthy, poolOnly, noPrice, brokenBook].map((r) => [idOf(r.asset), r]))

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const fail = (status: number, code: ApiErrorCode, message: string, detail?: Record<string, unknown>) =>
  json(status, { error: detail ? { code, message, detail } : { code, message } })

const NOT_MONITORED = (what: string) =>
  fail(404, 'ASSET_NOT_MONITORED', `Mock mode: there is no ${what} mock for this asset. See GET /v1/assets for the assets that have one.`)

function intIn(q: URLSearchParams, key: string, min: number, max = Number.MAX_SAFE_INTEGER): number | undefined | 'bad' {
  const raw = q.get(key)
  if (raw === null) return undefined
  if (!/^\d+$/.test(raw)) return 'bad'
  const n = Number(raw)
  return n >= min && n <= max ? n : 'bad'
}

function route(path: string, q: URLSearchParams): Response {
  if (path === '/health') return json(200, health)
  if (path === '/methodology') return json(200, methodology)
  if (path === '/exposures') return json(200, exposures)
  if (path === '/assets') return assets(q)

  const m = /^\/asset\/([^/]+)\/(depth|history)$/.exec(path)
  if (!m) return new Response('not found', { status: 404 })
  const raw = decodeURIComponent(m[1])
  if (!ASSET_ID.test(raw)) {
    return fail(400, 'INVALID_ASSET_ID', 'Invalid assetId format. Use CODE:ISSUER for an issued asset or XLM for the native asset.')
  }
  const id = raw.replace('%3A', ':')
  return m[2] === 'depth' ? depth(id, q) : historyOf(id, q)
}

function assets(q: URLSearchParams): Response {
  const band = q.get('band')
  const flag = q.get('hasFlag')
  const limit = intIn(q, 'limit', 1, 200)
  const offset = intIn(q, 'offset', 0)
  if (band !== null && !(BANDS as readonly string[]).includes(band)) return fail(400, 'INVALID_RANGE', `band "${band}" is not a known band`)
  if (flag !== null && !(FLAGS as readonly string[]).includes(flag)) return fail(400, 'INVALID_RANGE', `hasFlag "${flag}" is not a known flag`)
  if (limit === 'bad') return fail(400, 'INVALID_RANGE', 'limit: must be between 1 and 200')
  if (offset === 'bad') return fail(400, 'INVALID_RANGE', 'offset: must be a whole number')

  // No parameters: the file as it is. Otherwise filter and page its four rows.
  if (band === null && flag === null && limit === undefined && offset === undefined) return json(200, assetList)
  const filtered = assetList.items.filter((r) => (band === null || r.band === band) && (flag === null || r.flags.includes(flag)))
  const start = offset ?? 0
  const size = limit ?? 50
  return json(200, {
    ...assetList,
    items: filtered.slice(start, start + size),
    total: band === null && flag === null ? assetList.total : filtered.length,
    limit: size,
    offset: start,
  })
}

function depth(id: string, q: URLSearchParams): Response {
  const ledger = intIn(q, 'ledger', 1)
  if (ledger === 'bad') return fail(400, 'INVALID_RANGE', 'ledger must be a positive ledger sequence')
  if (ledger !== undefined) {
    // The mock health says historicalAvailable: true, so a replay answers here,
    // unlike the live deployment, which answers 503 HISTORICAL_UNAVAILABLE.
    if (id === idOf(historical.asset)) return json(200, historical)
    return fail(404, 'LEDGER_NOT_AVAILABLE', 'Mock mode: the only historical replay mock is for ' + idOf(historical.asset) + '.')
  }
  const reading = readings.get(id)
  return reading ? json(200, reading) : NOT_MONITORED('depth')
}

function historyOf(id: string, q: URLSearchParams): Response {
  const from = intIn(q, 'from', 1)
  const to = intIn(q, 'to', 1)
  const limit = intIn(q, 'limit', 1, 5000)
  const resolution = q.get('resolution')
  const source = q.get('source')
  if (from === 'bad' || to === 'bad' || (from === undefined) !== (to === undefined)) {
    return fail(400, 'INVALID_RANGE', 'from and to must both be positive ledger sequences, or both be omitted for the most recent stored readings.')
  }
  if (from !== undefined && to !== undefined) {
    if (to < from) return fail(400, 'INVALID_RANGE', 'to must not be before from.')
    if (to - from > MAX_LEDGER_SPAN) {
      return fail(400, 'INVALID_RANGE', 'The maximum range is 90 days per request.', { requestedLedgers: to - from, maxLedgers: MAX_LEDGER_SPAN })
    }
  }
  if (limit === 'bad') return fail(400, 'INVALID_RANGE', 'limit: must be between 1 and 5000')
  if (resolution !== null && resolution !== 'hour' && resolution !== 'day') return fail(400, 'INVALID_RANGE', 'resolution must be hour or day.')
  if (source !== null && !(DATA_SOURCES as readonly string[]).includes(source)) {
    return fail(400, 'INVALID_RANGE', `source must be one of ${DATA_SOURCES.join(', ')}.`, { allowed: [...DATA_SOURCES], source })
  }
  // Each history mock is served as it is, and its dataSource says so, whatever
  // source was asked for. The collapse timeline mock names a synthetic asset.
  if (id === idOf(collapseTimeline.asset)) return json(200, collapseTimeline)
  return id === idOf(history.asset) ? json(200, history) : NOT_MONITORED('history')
}

export const mockTransport: Transport = (path, query, signal) =>
  new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve(route(path, query))
    }, LATENCY_MS)
    if (signal?.aborted) abort()
    else signal?.addEventListener('abort', abort, { once: true })
  })
