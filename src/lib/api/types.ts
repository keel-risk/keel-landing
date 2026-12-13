// Response types for the Keel API, contract 1.16.0 (keel-backend/docs/api/keel-openapi.yaml).
//
// Everything is derived from ./schema.gen.ts, which `npm run api:types` generates
// from the contract. Never edit that file; regenerate it.
//
// One deliberate tightening, decided by Al on 30 November 2026: many keys are left
// out of the contract's `required` lists although the live API and every mock
// always send them, with null when the figure is absent. Those keys are typed
// here as present and nullable (`T | null`), so a consumer handles exactly one
// absence, null, which means "not measured" and never zero. The lists below name
// each such key. Keys that really are optional and absent today (primaryQuote,
// pairsEvaluated, bandDrivenBy, xlmUsdcRate, reconstruction, Error.detail) and
// the open-ended `thresholds` map keep the contract's `?:`.
import type { components, operations } from './schema.gen'

type S = components['schemas']

/** The contract leaves K optional, but every response sends it. */
type Sent<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>

/** A high-precision decimal string. Never parseFloat it; use decimal.js. */
export type Decimal = S['Decimal']
export type AssetType = S['AssetType']
export type Asset = S['Asset']
export type DataSource = S['DataSource']
export type Flag = S['Flag']
export type Band = S['Band']
export type BandConfidence = S['BandConfidence']
export type PriceSource = S['AssetRisk']['priceSource']
export type DepthPoint = S['DepthPoint']
export type ManipulationCost = S['ManipulationCost']
export type SupportingNotes = S['SupportingNotes']
export type VolumeToSupply = S['VolumeToSupply']
export type LastGenuineTrade = S['LastGenuineTrade']
export type PairSummary = S['PairSummary']
export type Reconstruction = S['Reconstruction']

/** Every flag, in the contract's order. `satisfies` breaks the build if the enum moves. */
export const FLAGS = [
  'NO_EXECUTABLE_PRICE',
  'ZERO_DEPTH_2PCT',
  'MANIPULATION_CHEAP',
  'MANIPULATION_RATIO_LOW',
  'NO_GENUINE_TRADE_30D',
  'NO_GENUINE_TRADE_7D',
  'HOLDER_CONCENTRATION_EXTREME',
  'HOLDER_CONCENTRATION_HIGH',
  'THIN_DEPTH_5PCT',
  'WASH_TRADE_SUSPECTED',
  'SPREAD_EXTREME',
  'PRICE_SOURCE_CONFLICT',
] as const satisfies readonly Flag[]
type MissingFlag = Exclude<Flag, (typeof FLAGS)[number]>
const flagsComplete: [MissingFlag] extends [never] ? true : MissingFlag = true
void flagsComplete

export const BANDS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const satisfies readonly Band[]
export const DATA_SOURCES = ['horizon', 'hubble', 'offers-implied', 'trades-implied'] as const satisfies readonly DataSource[]

// ---------------------------------------------------------------- meta

export type Health = Sent<S['Health'], 'latestScanAt' | 'latestScanLedgerSeq' | 'assetsMonitored' | 'historicalAvailable' | 'buildRevision'>

export type Methodology = Sent<S['Methodology'], 'calibrationNote'>

// ---------------------------------------------------------------- assets

export type OracleResistance = Sent<S['OracleResistance'], 'ratio' | 'totalAttackCost'>

type AssetRiskSent =
  | 'midPrice'
  | 'poolSpotPrice'
  | 'priceDivergencePct'
  | 'maxSafeCollateral'
  | 'maxSafeCollateralLiquidation'
  | 'maxSafeCollateralManipulation'
  | 'holderTop1Pct'
  | 'holderTop10Pct'
  | 'holderHhi'
  | 'volumeToSupply'
  | 'lastGenuineTrade'
  | 'tradesExcludedPct'
  | 'supportingNotes'

/**
 * GET /asset/{assetId}/depth. `flags` were triggered; `unevaluatedFlags` were never
 * checked, which is not a pass. A flag in neither list was checked and did not fire.
 * `reconstruction` absent means a direct reading, not a walk that found nothing.
 */
export type AssetRisk = Sent<Omit<S['AssetRisk'], 'oracleResistance'>, AssetRiskSent> & {
  oracleResistance: OracleResistance | null
}

export type AssetSummary = Sent<S['AssetSummary'], 'midPrice' | 'priceSource' | 'depth5PctBuySide' | 'maxSafeCollateral'>

export type AssetListResponse = Omit<S['AssetListResponse'], 'items'> & { items: AssetSummary[] }

// ---------------------------------------------------------------- history

export type HistoryPoint = Sent<
  S['HistoryPoint'],
  'midPrice' | 'depth2PctBuySide' | 'depth5PctBuySide' | 'depth10PctBuySide' | 'manipulationCost50Pct' | 'maxSafeCollateral'
>

export type HistoryGap = NonNullable<S['HistoryResponse']['gaps']>[number]

/** DEC-030 and docs/methodology/13-collapse-timeline.md, served on /history since contract 1.15.1. */
export type CollapseRule = S['CollapseRule']
export type CollapseMarker = S['CollapseMarker']
/** `exit` is null exactly when `ongoing`; `entry.afterLedgerSeq` is null exactly when `openAtStart`. */
export type CollapseEvent = S['CollapseEvent']

/**
 * GET /asset/{assetId}/history. One `dataSource` per response: never merge two
 * responses into one series, and never interpolate across `gaps`. Without a
 * from/to window `resolution` is still sent but no bucketing was applied.
 */
export type HistoryResponse = Omit<S['HistoryResponse'], 'gaps' | 'points'> & {
  gaps: HistoryGap[]
  points: HistoryPoint[]
}

// ---------------------------------------------------------------- exposure

export type ExposureCoverage = S['ExposureCoverage']
export type ExposureVerdict = S['ExposureVerdict']
export type ExposurePool = S['ExposurePool']
export type ExposureCaveat = S['ExposureCaveat']
export type ExposureRowMonitored = S['ExposureRowMonitored']
export type ExposureRowQuoteAsset = S['ExposureRowQuoteAsset']
export type ExposureRowNotMonitored = S['ExposureRowNotMonitored']
/** Discriminated by `coverage`. Only a MONITORED row has a verdict. */
export type ExposureRow = S['ExposureRow']
export type RatioDisplay = S['ExposureResponse']['ratioDisplay']
export type ExposureResponse = S['ExposureResponse']

// ---------------------------------------------------------------- signals

/** DEC-031: `transition`, `collapse_entry`, `collapse_exit`. */
export type SignalKind = S['SignalKind']
export type SignalReading = S['SignalReading']
/**
 * One event of /feed.atom and /stream. `emittedAt` is sent by the stream only;
 * the feed carries the same object without it.
 */
export type SignalEvent = S['SignalEvent']

// ---------------------------------------------------------------- errors

export type ApiErrorCode = S['Error']['error']['code']
export type ApiErrorBody = S['Error']

// ---------------------------------------------------------------- query parameters

export type AssetsQuery = NonNullable<operations['listAssets']['parameters']['query']>

/**
 * `ledger` stays in the type because the contract has it, but historical replay is
 * unavailable on every current deployment (503 HISTORICAL_UNAVAILABLE). Don't send it.
 */
export type DepthQuery = NonNullable<operations['getAssetDepth']['parameters']['query']>

type HistoryQueryAll = NonNullable<operations['getAssetHistory']['parameters']['query']>

/** `from` and `to` together (at most 1 555 200 ledgers apart) or neither. */
export type HistoryQuery = Omit<HistoryQueryAll, 'from' | 'to'> &
  ({ from: number; to: number } | { from?: never; to?: never })

// ---------------------------------------------------------------- envelope

/** The two response headers the API exposes through CORS. Null when not sent. */
export interface KeelHeaders {
  /** X-Keel-Staleness-Seconds. Sent on /assets, /exposures and /depth only. */
  stalenessSeconds: number | null
  /** X-Keel-Methodology-Version */
  methodologyVersion: string | null
}

export interface KeelResponse<T> {
  body: T
  headers: KeelHeaders
  status: number
}
