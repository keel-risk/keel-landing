import Decimal from 'decimal.js'
import type { RatioDisplay } from './types'

const ROUNDING: Record<RatioDisplay['rounding'], Decimal.Rounding> = {
  CEILING: Decimal.ROUND_CEIL,
}

/**
 * An exposure ratio (ratioA, ratioLiq, ratioMan) shown the way the response's own
 * `ratioDisplay` says. The API already sends them at those places, so this is
 * a no-op today; it exists so the rule is read from the response and never
 * hard-coded. Null stays null: no ratio exists for that row.
 */
export function formatRatio(value: string | null, display: RatioDisplay): string | null {
  if (value === null) return null
  return new Decimal(value).toFixed(display.decimalPlaces, ROUNDING[display.rounding])
}
