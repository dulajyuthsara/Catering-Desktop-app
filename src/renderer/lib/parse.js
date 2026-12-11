/**
 * Turns what staff type into values for the main process. These functions only read text.
 * They never add, multiply or compare amounts (money is parsed by shared/money.js).
 */
import { addDays, isBusinessDate } from '/shared/dates.js';
import { MAX_CENTS, parseMoney } from '/shared/money.js';

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "12,500" -> 12500. Returns null for anything that is not a whole number. */
export function parseQuantity(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.trim().replace(/\s+/g, '');
  if (!/^(\d{1,3}(,\d{3})+|\d+)$/.test(cleaned)) return null;
  const value = Number(cleaned.replace(/,/g, ''));
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Accepts "12/12/2026" (day first), "12-12-2026", "12 Dec 2026", "2026-12-12", and the words
 * "today" and "tomorrow". Returns YYYY-MM-DD, or null when it is not a real date.
 */
export function parseDateInput(text, today) {
  if (typeof text !== 'string') return null;
  const value = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (today && value === 'today') return today;
  if (today && value === 'tomorrow') return addDays(today, 1);
  let year; let month; let day;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (match) [, year, month, day] = match;
  else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value))) [, day, month, year] = match;
  else if ((match = /^(\d{1,2}) ([a-z]{3})[a-z]*,? (\d{4})$/.exec(value))) {
    [, day, , year] = match;
    month = MONTH_NAMES.indexOf(match[2]) + 1;
    if (month === 0) return null;
  } else return null;
  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isBusinessDate(date) ? date : null;
}

/** "Rs. 12,500", "12500.5" -> cents; { empty: true } for blank text; { error } for bad text. */
export function readMoney(text, { allowZero = true } = {}) {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return { empty: true, cents: null };
  const cents = parseMoney(trimmed);
  if (cents === null || cents > MAX_CENTS) {
    return { error: 'Enter an amount like 12,500 or 12,500.50 (up to 2 decimals).', cents: null };
  }
  if (!allowZero && cents === 0) return { error: 'Amount must be more than LKR 0.00.', cents };
  return { cents };
}
