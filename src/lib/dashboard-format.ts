// Display helpers for the dashboard. Strings in, strings out: a value from the API never becomes a number.
import type { Band, ExposureVerdict, Flag } from './api/types'
import { splitDecimal } from './format'

/** Full decimal as the API sent it, grouped. Null is "not measurable", never zero. */
export function fmtAmount(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'not measurable'
  const { sign, int, frac } = splitDecimal(value)
  return frac ? `${sign}${int}.${frac}` : `${sign}${int}`
}

/**
 * Rounded for reading, half up: two decimals, or four significant digits below 1 so a
 * small figure never reads as 0.00. Digit work through BigInt, never a float. Show the
 * exact value beside it (fmtAmount, e.g. as a title): this one is not the figure.
 */
export function fmtAmountShort(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'not measurable'
  const sign = value.startsWith('-') ? '-' : ''
  const [intRaw, frac = ''] = (sign ? value.slice(1) : value).split('.')
  const firstSig = frac.search(/[1-9]/)
  const small = /^0*$/.test(intRaw) && firstSig >= 0
  const places = small ? firstSig + 4 : 2
  const kept = BigInt(intRaw + frac.padEnd(places, '0').slice(0, places))
  const n = (frac[places] ?? '0') >= '5' ? kept + BigInt(1) : kept
  const digits = n.toString().padStart(places + 1, '0')
  const int = digits.slice(0, -places).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  const fracOut = small ? digits.slice(-places).replace(/0+$/, '') : digits.slice(-places)
  return `${n === BigInt(0) ? '' : sign}${int}${fracOut ? '.' + fracOut : ''}`
}

/** "CODE:ISSUER" for an issued asset, "XLM" for native. Matches the contract's AssetId pattern. */
export function assetId(asset: { code: string; type: string; issuer: string | null }): string {
  return asset.type === 'native' || asset.issuer === null ? 'XLM' : `${asset.code}:${asset.issuer}`
}

export const BAND_ORDER: Band[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']

export const BAND_COPY: Record<Band, string> = {
  LOW: 'Deep, balanced liquidity on both sides. Large trades barely move the price.',
  MEDIUM: 'Liquidity covers everyday size, but bigger trades start to move the price.',
  HIGH: 'Thin liquidity. A large sale or a deliberate push could move the price a long way.',
  CRITICAL: 'Too thin or too broken to trust as collateral, including when there is no price at all.',
}

/** Plain meaning of each flag, in the contract's order. Thresholds match GET /methodology at 1.0.8-draft. */
export const FLAG_COPY: Record<Flag, string> = {
  NO_EXECUTABLE_PRICE: 'No order book and no pool, so there is no price anyone can trade at.',
  ZERO_DEPTH_2PCT: 'No depth within 2% of the price on one side.',
  MANIPULATION_CHEAP: 'Pushing the price up through the order book costs less than 10,000 USDC at some reachable step.',
  MANIPULATION_RATIO_LOW: 'Pushing the price up through the order book costs less than 0.1% of the circulating supply value at some reachable step.',
  NO_GENUINE_TRADE_30D: 'No genuine trade in the last 30 days.',
  NO_GENUINE_TRADE_7D: 'No genuine trade in the last 7 days.',
  HOLDER_CONCENTRATION_EXTREME: 'The largest single holder controls more than 50% of the circulating supply.',
  HOLDER_CONCENTRATION_HIGH: 'The ten largest holders control more than 80% of the circulating supply.',
  THIN_DEPTH_5PCT: 'Depth within 5% of the price is below the chosen threshold.',
  WASH_TRADE_SUSPECTED: 'More than half of 30-day volume is excluded by the genuine trade rules.',
  SPREAD_EXTREME: 'The bid-ask spread is extreme.',
  PRICE_SOURCE_CONFLICT: 'The order book price and the pool price differ by more than 10%.',
}

/** Meanings from the ExposureVerdict description in keel-openapi.yaml. */
export const VERDICT_COPY: Record<ExposureVerdict, string> = {
  NO_EXPOSURE: 'Nothing is supplied in any pool.',
  UNKNOWN: 'Keel has no C_max for this asset, so no verdict. Unknown is not the same as safe.',
  EXCEEDS: 'More is supplied than the market can support.',
  WITHIN: 'Supplied collateral is within what the market can support.',
  EXPOSURE_UNPRICED: 'Collateral is supplied, but there is no price to value it.',
}

export const BLEND_USTRY_ID = 'USTRY:GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC'
export const EXPLOIT_DAY = '2026-02-22'
