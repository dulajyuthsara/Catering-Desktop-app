/**
 * The only money module (F-01). Amounts are integer cents (LKR x 100) from input
 * to storage to calculation. Text is parsed without passing through a float, and
 * cents become text only for display.
 */

/** LKR 10,000,000,000.00. Keeps every realistic sum far inside safe integers. */
export const MAX_CENTS = 1_000_000_000_000;

export function isCents(value) {
  return Number.isSafeInteger(value) && Math.abs(value) <= MAX_CENTS;
}

/**
 * Parses what staff type: "12500", "12,500", "Rs. 12,500.50", "LKR 12500.5".
 * Returns integer cents, or null when the text is not a valid amount.
 */
export function parseMoney(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.trim().replace(/^(?:lkr|rs\.?)\s*/i, '').replace(/\s+/g, '');
  const match = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const rupees = Number(match[1].replace(/,/g, ''));
  const cents = Number((match[2] ?? '').padEnd(2, '0'));
  const total = rupees * 100 + cents;
  return isCents(total) ? total : null;
}

/** 1250050 -> "12,500.50". Integer arithmetic only. */
export function formatAmount(cents) {
  if (!Number.isSafeInteger(cents)) throw new TypeError(`Not integer cents: ${cents}`);
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const rupees = String(Math.trunc(absolute / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
  return `${sign}${rupees}.${String(absolute % 100).padStart(2, '0')}`;
}

/** 1250050 -> "LKR 12,500.50". */
export function formatMoney(cents, symbol = 'LKR') {
  const text = formatAmount(Math.abs(cents));
  return `${cents < 0 ? '-' : ''}${symbol} ${text}`;
}

/** Whole rupees for compact chart axes: 12500050 -> "125K". Display only. */
export function formatCompact(cents) {
  const rupees = Math.abs(cents) / 100;
  const sign = cents < 0 ? '-' : '';
  const scaled = (value, suffix) => `${sign}${value.toFixed(value >= 10 ? 0 : 1).replace(/\.0$/, '')}${suffix}`;
  if (rupees >= 1_000_000) return scaled(rupees / 1_000_000, 'M');
  if (rupees >= 1_000) return scaled(rupees / 1_000, 'K');
  return `${sign}${Math.round(rupees)}`;
}

/** Multiplies a unit price by a whole quantity and refuses anything inexact. */
export function multiplyCents(unitCents, quantity) {
  const total = unitCents * quantity;
  if (!isCents(unitCents) || !Number.isSafeInteger(quantity) || !isCents(total)) {
    throw new RangeError(`Amount out of range: ${unitCents} x ${quantity}`);
  }
  return total;
}

export function sumCents(values) {
  let total = 0;
  for (const value of values) total += value;
  if (!isCents(total)) throw new RangeError(`Sum out of range: ${total}`);
  return total;
}

/**
 * PC-27: a share of an amount in basis points (1000 = 10%), to the nearest cent, half up.
 * Split so the product never leaves the safe integer range.
 */
export function centsOfShare(cents, basisPoints) {
  const whole = Math.floor(cents / 10_000);
  const rest = cents - whole * 10_000;
  return whole * basisPoints + Math.floor((rest * basisPoints + 5_000) / 10_000);
}

/**
 * PC-27: "Discount 10%" while the amount is still that share of the price before the discount. A
 * booking changed after confirmation keeps the agreed amount, which may no longer be the share.
 */
export function discountLabel({ discountBp, discountCents, contractTotalCents }) {
  if (!discountBp || centsOfShare(contractTotalCents + discountCents, discountBp) !== discountCents) return 'Discount';
  return `Discount ${formatShare(discountBp)}`;
}

/** "10%", "12.5%" or "7.25%" from basis points. */
export function formatShare(basisPoints) {
  return `${Number((basisPoints / 100).toFixed(2))}%`;
}

/**
 * Percentage with two decimals, for display only. Returns null when the base is
 * zero, because a margin on nothing is undefined, not 0%.
 */
export function percentOf(part, whole) {
  if (!whole) return null;
  return Math.round((part / whole) * 10_000) / 100;
}
