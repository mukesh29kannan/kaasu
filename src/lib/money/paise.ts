/**
 * KAASU Money Engine — Integer Paise Representation
 *
 * All monetary amounts are stored and calculated in integer paise:
 *   ₹1,250.75 -> 125075 paise
 *
 * Floating-point parseFloat() is strictly forbidden for money parsing or math.
 */

export const MAX_SAFE_PAISE = Number.MAX_SAFE_INTEGER;
export const MIN_SAFE_PAISE = Number.MIN_SAFE_INTEGER;

export function assertSafePaise(value: number, label = 'Amount'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer in paise. Received: ${String(value)}`);
  }
  return value;
}

export function assertNonNegativePaise(value: number, label = 'Amount'): number {
  assertSafePaise(value, label);
  if (value < 0) {
    throw new RangeError(`${label} cannot be negative. Received: ${value}`);
  }
  return value;
}

export function assertPositivePaise(value: number, label = 'Amount'): number {
  assertSafePaise(value, label);
  if (value <= 0) {
    throw new RangeError(`${label} must be greater than zero. Received: ${value}`);
  }
  return value;
}

export function addPaise(a: number, b: number): number {
  assertSafePaise(a, 'Left operand');
  assertSafePaise(b, 'Right operand');
  const sum = a + b;
  return assertSafePaise(sum, 'Sum');
}

export function subtractPaise(a: number, b: number): number {
  assertSafePaise(a, 'Minuend');
  assertSafePaise(b, 'Subtrahend');
  const diff = a - b;
  return assertSafePaise(diff, 'Difference');
}

export function sumPaise(values: readonly number[]): number {
  let total = 0;
  for (const val of values) {
    total = addPaise(total, val);
  }
  return total;
}

export interface ParseMoneyOptions {
  allowNegative?: boolean;
  allowZero?: boolean;
}

/**
 * Safely parses a human-entered INR rupee string (e.g. "1,25,000.50", "₹450", "99.9")
 * into integer paise without ever calling parseFloat().
 */
export function parseRupeesToPaise(
  input: string | number,
  options: ParseMoneyOptions = {},
): number {
  const { allowNegative = false, allowZero = false } = options;

  let raw: string;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new Error('Amount must be a finite number');
    }
    // Convert finite JS number cleanly with fixed string check — forbid scientific notation
    raw = String(input);
    if (raw.includes('e') || raw.includes('E')) {
      throw new Error('Scientific notation is not permitted for monetary amounts');
    }
  } else if (typeof input === 'string') {
    raw = input;
  } else {
    throw new Error('Amount must be a string or number');
  }

  // Strip ₹ symbol, whitespace, and thousands separators (commas)
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();

  if (!cleaned) {
    throw new Error('Amount is required');
  }

  const pattern = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;
  const match = pattern.exec(cleaned);
  if (!match) {
    throw new Error(
      'Invalid monetary amount. Enter a valid number with up to 2 decimal places (e.g. 1250.75).',
    );
  }

  const isNegative = Boolean(match[1]);
  const wholePartStr = match[2] ?? '0';
  const fracPartStr = (match[3] ?? '').padEnd(2, '0');

  if (isNegative && !allowNegative) {
    throw new Error('Negative amounts are not allowed here');
  }

  // Use BigInt to safely verify bounds before converting to JS safe integer
  const wholeBig = BigInt(wholePartStr);
  const fracBig = BigInt(fracPartStr);
  let paiseBig = wholeBig * 100n + fracBig;
  if (isNegative) {
    paiseBig = -paiseBig;
  }

  if (paiseBig > BigInt(MAX_SAFE_PAISE) || paiseBig < BigInt(MIN_SAFE_PAISE)) {
    throw new RangeError('Amount exceeds maximum safe monetary limit');
  }

  const paise = Number(paiseBig);
  if (!allowZero && paise === 0) {
    throw new Error('Amount must be greater than ₹0.00');
  }

  return assertSafePaise(paise, 'Parsed amount');
}

/**
 * Converts integer paise back to an exact decimal string without floating-point math.
 * Example: 125075 -> "1250.75", -50 -> "-0.50"
 */
export function paiseToRupeeString(paise: number): string {
  assertSafePaise(paise, 'Paise');
  const sign = paise < 0 ? '-' : '';
  const absBig = BigInt(Math.abs(paise));
  const whole = absBig / 100n;
  const frac = (absBig % 100n).toString().padStart(2, '0');
  return `${sign}${whole.toString()}.${frac}`;
}

const inrFormatterWithDecimals = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrFormatterWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const inrNumberFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export interface FormatPaiseOptions {
  showDecimals?: boolean;
  showSign?: boolean;
}

/**
 * Formats integer paise into Indian Rupee notation (en-IN).
 * Example: 125075 -> "₹1,250.75", 10000000 -> "₹1,00,000.00"
 */
export function formatPaise(paise: number, options: FormatPaiseOptions = {}): string {
  assertSafePaise(paise, 'Paise');
  const { showDecimals = true, showSign = false } = options;

  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const wholeRupees = Math.trunc(absPaise / 100);
  const remPaise = absPaise % 100;

  let formatted: string;
  if (!showDecimals && remPaise === 0) {
    formatted = inrFormatterWhole.format(wholeRupees);
  } else {
    // Format whole rupees with en-IN grouping, then append exact 2-digit paise
    // so large values never lose precision to float64 mantissa.
    const wholeGrouped = inrNumberFormatter.format(wholeRupees);
    const paiseStr = String(remPaise).padStart(2, '0');
    formatted = `₹${wholeGrouped}.${paiseStr}`;
  }

  if (isNegative) {
    return `-${formatted}`;
  }
  if (showSign && paise > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/**
 * Formats integer paise into compact Indian units for chart axes (K, L, Cr).
 */
export function formatPaiseCompact(paise: number): string {
  assertSafePaise(paise, 'Paise');
  const sign = paise < 0 ? '-' : '';
  const absRupees = Math.abs(paise) / 100;

  if (absRupees >= 1_00_00_000) {
    return `${sign}₹${(absRupees / 1_00_00_000).toFixed(absRupees >= 10_00_00_000 ? 0 : 1)}Cr`;
  }
  if (absRupees >= 1_00_000) {
    return `${sign}₹${(absRupees / 1_00_000).toFixed(absRupees >= 10_00_000 ? 0 : 1)}L`;
  }
  if (absRupees >= 1_000) {
    return `${sign}₹${(absRupees / 1_000).toFixed(absRupees >= 10_000 ? 0 : 1)}K`;
  }
  return `${sign}${inrFormatterWithDecimals.format(absRupees).replace(/\.00$/, '')}`;
}
