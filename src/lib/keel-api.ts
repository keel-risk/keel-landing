// Keel API client for the dashboard pages. Response shapes come from
// keel-backend/docs/api/keel-openapi.yaml. Money and ratio values are decimal STRINGS:
// they are never converted to numbers here.
//
// The API is public, read only, and takes no key, so its base URL is not a secret.
// It is read from VITE_KEEL_API_URL at build time (see .env.example).

export type Band = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export interface AssetRef {
  code: string
  type: 'native' | 'credit_alphanum4' | 'credit_alphanum12'
  issuer: string | null
}

export interface AssetListItem {
  asset: AssetRef
  quote: AssetRef
  midPrice: string | null
  priceSource: 'book' | 'pool' | 'none'
  depth5PctBuySide: string
  maxSafeCollateral: string | null
  band: Band
  bandConfidence: 'full' | 'partial'
  flags: string[]
  ledgerSeq: number
}

export interface AssetListResponse {
  total: number
  limit: number
  offset: number
  methodologyVersion: string
  items: AssetListItem[]
}

export interface DepthPoint {
  delta: number
  buySide: string
  sellSide: string
  fromSdex: string
  fromAmm: string
}

export interface ManipulationPoint {
  delta: number
  targetPrice: string
  cost: string
  reachable: boolean
}

export interface AssetDetail {
  asset: AssetRef
  quote: AssetRef
  ledgerSeq: number
  ledgerClosedAt: string
  computedAt: string
  methodologyVersion: string
  dataSource: string
  midPrice: string | null
  priceSource: 'book' | 'pool' | 'none'
  spreadPct: string | null
  depth: DepthPoint[]
  manipulationCostCombined: ManipulationPoint[]
  holderTop1Pct: string | null
  holderTop10Pct: string | null
  volumeToSupply: { d1: string | null; d7: string | null; d30: string | null } | null
  lastGenuineTrade: { ledgerSeq: number; at: string } | null
  maxSafeCollateral: string | null
  flags: string[]
  unevaluatedFlags: string[]
  band: Band
  bandConfidence: 'full' | 'partial'
  warnings: string[]
}

export interface HistoryPoint {
  ledgerSeq: number
  ledgerClosedAt: string
  band?: Band
  flags?: string[]
  midPrice?: string | null
  maxSafeCollateral?: string | null
  manipulationCost50Pct?: string | null
}

export interface CollapseEvent {
  openAtStart: boolean
  ongoing: boolean
  entry: { atLedgerClosedAt: string | null } | null
  exit: { atLedgerClosedAt: string | null } | null
  longestGapSeconds: number
}

export interface HistoryResponse {
  asset: AssetRef
  quote: AssetRef
  from: number | null
  to: number | null
  methodologyVersion: string
  dataSource: string
  gaps: { from: number; to: number; reason: string }[]
  points: HistoryPoint[]
  collapseEvents?: CollapseEvent[]
}

export interface ExposurePool {
  poolAddress: string
  poolLedgerSeq: number
  suppliedUnits: string
  exposureUsdc: string | null
}

export interface ExposureRow {
  coverage: 'MONITORED' | 'QUOTE_ASSET' | 'NOT_MONITORED'
  contractAddress: string
  asset: AssetRef | null
  ledgerSeq: number
  methodologyVersion: string
  suppliedUnits: string
  exposureUsdc: string | null
  // Optional on purpose: QUOTE_ASSET and NOT_MONITORED rows omit the comparison fields.
  pools?: ExposurePool[]
  verdict?: 'NO_EXPOSURE' | 'UNKNOWN' | 'EXCEEDS' | 'WITHIN' | 'EXPOSURE_UNPRICED'
  maxSafeCollateral?: string | null
  caveats?: { code: string; text: string }[]
}

export interface ExposureResponse {
  items: ExposureRow[]
}

export interface MethodologyResponse {
  version: string
  documentUrl: string
  calibrated: boolean
  calibrationNote: string
  thresholds: Record<string, string | number>
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  latestScanAt: string | null
  latestScanLedgerSeq: number | null
  assetsMonitored: number
  methodologyVersion: string
  historicalAvailable: boolean
  buildRevision: string
}

interface ErrorBody {
  error?: { code?: string; message?: string }
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string }

const BASE = (import.meta.env.VITE_KEEL_API_URL ?? '').replace(/\/+$/, '')

export const apiConfigured = BASE.length > 0

async function get<T>(path: string, query?: Record<string, string | number | undefined>): Promise<ApiResult<T>> {
  if (!apiConfigured) {
    return { ok: false, status: 0, code: 'NOT_CONFIGURED', message: 'VITE_KEEL_API_URL is not set. Copy .env.example to .env.local.' }
  }
  const url = new URL(BASE + path)
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v))
  }
  let res: Response
  try {
    res = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
  } catch {
    return { ok: false, status: 0, code: 'UNREACHABLE', message: 'The Keel API cannot be reached.' }
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ErrorBody | null
    return {
      ok: false,
      status: res.status,
      code: body?.error?.code ?? `HTTP_${res.status}`,
      message: body?.error?.message ?? `The API answered HTTP ${res.status}.`,
    }
  }
  return { ok: true, data: (await res.json()) as T }
}

/** Asset ids are CODE:ISSUER, or XLM. The colon stays unencoded, as the contract allows. */
function assetPath(assetId: string): string {
  return `/asset/${encodeURIComponent(assetId).replace('%3A', ':')}`
}

export const keelApi = {
  health: () => get<HealthResponse>('/health'),
  methodology: () => get<MethodologyResponse>('/methodology'),
  assets: (q: { band?: string; hasFlag?: string; limit?: number; offset?: number }) =>
    get<AssetListResponse>('/assets', { band: q.band, hasFlag: q.hasFlag, limit: q.limit, offset: q.offset }),
  depth: (assetId: string) => get<AssetDetail>(`${assetPath(assetId)}/depth`),
  // Without from and to, the API returns every stored reading for the source.
  history: (assetId: string) => get<HistoryResponse>(`${assetPath(assetId)}/history`),
  exposures: () => get<ExposureResponse>('/exposures'),
}
