/**
 * Exact-decimal rounding of Moonshot amounts to hundredths.
 *
 * The reported JSON number is rounded through its shortest round-trip decimal form — the
 * exact decimal the platform reported after parsing — instead of binary floating point
 * arithmetic, whose artifacts (`(2.675).toFixed(2)` → `"2.67"`) would violate the
 * arithmetic rounding rule (halves away from zero). The rendered form is fixed
 * two-decimal text: no `Intl`, no grouping, no exponent notation, and a rounded-to-zero
 * negative amount loses its sign (`-0.001` → `"0.00"`).
 */

/** One money figure rounded for display: fixed two-decimal text plus its verdict sign. */
export interface MoonshotRoundedAmount {
  /** Fixed two-decimal string with the sign carried: `"2.13"`, `"-2.13"`, or `"0.00"`. */
  readonly display: string
  /** True iff the rounded value is strictly greater than zero. */
  readonly isPositive: boolean
}

const DECIMAL_POINT = "."
const EXPONENT_MARKER = "e"
const MINUS_SIGN = "-"
const ZERO = "0"
const NINE = "9"
const ROUND_UP_FROM = "5"
const FRACTION_DIGITS = 2

/**
 * Splits one shortest decimal text into its mantissa and numeric exponent (0 when the
 * text carries no exponent notation).
 */
function splitExponent(text: string): { mantissa: string; exponent: number } {
  const markerIndex = text.indexOf(EXPONENT_MARKER)
  if (markerIndex === -1) return { mantissa: text, exponent: 0 }
  return { mantissa: text.slice(0, markerIndex), exponent: Number(text.slice(markerIndex + 1)) }
}

/**
 * Expands one non-negative shortest decimal text into plain integer and fraction digit
 * strings by shifting the decimal point, so rounding can work positionally on digits.
 */
function expandDecimalDigits(text: string): { integerDigits: string; fractionDigits: string } {
  const { mantissa, exponent } = splitExponent(text)
  const pointIndex = mantissa.indexOf(DECIMAL_POINT)
  const digitText =
    pointIndex === -1 ? mantissa : mantissa.slice(0, pointIndex) + mantissa.slice(pointIndex + 1)
  const shift = (pointIndex === -1 ? mantissa.length : pointIndex) + exponent
  if (shift <= 0) {
    return { integerDigits: ZERO, fractionDigits: ZERO.repeat(-shift) + digitText }
  }
  if (shift >= digitText.length) {
    return {
      integerDigits: digitText + ZERO.repeat(shift - digitText.length),
      fractionDigits: "",
    }
  }
  return {
    integerDigits: digitText.slice(0, shift),
    fractionDigits: digitText.slice(shift),
  }
}

/** Adds one to a non-negative decimal digit string, propagating the carry. */
function addOne(digits: string): string {
  const characters = digits.split("")
  for (let index = characters.length - 1; index >= 0; index -= 1) {
    const digit = characters[index]
    if (digit === undefined) break
    if (digit !== NINE) {
      characters[index] = String(Number(digit) + 1)
      return characters.join("")
    }
    characters[index] = ZERO
  }
  return `1${characters.join("")}`
}

/**
 * Rounds one reported amount to two fractional digits with arithmetic rounding — halves
 * round away from zero — applied to the exact reported decimal, and reports whether the
 * rounded value is strictly positive so display and verdict share one figure.
 *
 * Total over every finite number: huge or tiny magnitudes (whose shortest form uses
 * exponent notation) are expanded into plain digits, never fail, and never render in
 * scientific notation.
 *
 * @param amount - The reported balance figure (any finite number).
 * @returns The fixed two-decimal display text and whether the rounded value is positive.
 */
export function roundToHundredths(amount: number): MoonshotRoundedAmount {
  const negative = amount < 0
  const { integerDigits, fractionDigits } = expandDecimalDigits(String(Math.abs(amount)))
  const keptFraction = (fractionDigits + ZERO.repeat(FRACTION_DIGITS)).slice(0, FRACTION_DIGITS)
  const roundsUp = fractionDigits.charAt(FRACTION_DIGITS) >= ROUND_UP_FROM
  const roundedDigits = roundsUp
    ? addOne(integerDigits + keptFraction)
    : integerDigits + keptFraction
  const isZero = /^0+$/.test(roundedDigits)
  const magnitude = `${roundedDigits.slice(0, -FRACTION_DIGITS)}.${roundedDigits.slice(-FRACTION_DIGITS)}`
  return {
    display: negative && !isZero ? `${MINUS_SIGN}${magnitude}` : magnitude,
    isPositive: !negative && !isZero,
  }
}
