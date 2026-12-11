/** Display only. Every amount arrives as integer cents and every date as YYYY-MM-DD (F-01, S-11). */
import { formatDate, formatDateRange, formatDateWithDay, formatMonth, formatTime, formatTimestamp, toBusinessDate, toBusinessTime } from '/shared/dates.js';
import { formatAmount, formatMoney } from '/shared/money.js';
import { displayName, fullName, pluralize } from '/shared/text.js';
import { session } from './session.js';

export { displayName, formatDate, formatDateRange, formatDateWithDay, formatMonth, formatTime, formatTimestamp, fullName, pluralize };

const NBSP = '\u00a0';

/** 1250000 -> "LKR 12,500.00" with a non-breaking space. */
export function money(cents) {
  if (cents === null || cents === undefined) return '';
  return formatMoney(cents, session.currencySymbol).replace(' ', NBSP);
}

/** The number without the currency, for narrow columns that say LKR in the heading. */
export function amount(cents) {
  return cents === null || cents === undefined ? '' : formatAmount(cents);
}

/** 1200 -> "1,200". */
export function count(value) {
  return value === null || value === undefined ? '' : Number(value).toLocaleString('en-US');
}

/** The date or a muted dash. */
export const dateOrDash = (date) => (date ? formatDate(date) : '-');

/** The clock time for something that happened today, and the date for anything older. */
export function timeOrDate(timestamp) {
  const instant = new Date(timestamp);
  const date = toBusinessDate(instant);
  return date === session.today ? formatTime(toBusinessTime(instant)) : formatDate(date);
}
