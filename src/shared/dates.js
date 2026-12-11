/**
 * The only date module (S-11). A business date is the string `YYYY-MM-DD` as the
 * calendar reads in Asia/Colombo. Timestamps are UTC ISO 8601.
 *
 * Arithmetic uses day numbers in UTC, so the computer's own time zone and any
 * daylight-saving rule never change a result.
 */

export const BUSINESS_TIME_ZONE = 'Asia/Colombo';

const DAY_MS = 86_400_000;
/** Sri Lanka has been at UTC+05:30 without daylight saving since 2006. */
const COLOMBO_OFFSET_MS = 5.5 * 3_600_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const colomboParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function partsInColombo(instant) {
  const parts = {};
  for (const { type, value } of colomboParts.formatToParts(instant)) parts[type] = value;
  return parts;
}

/** The business date at an instant. 18:45 UTC is already the next day in Colombo. */
export function toBusinessDate(instant) {
  const { year, month, day } = partsInColombo(instant);
  return `${year}-${month}-${day}`;
}

/** The business clock time at an instant, `HH:MM`. */
export function toBusinessTime(instant) {
  const { hour, minute } = partsInColombo(instant);
  return `${hour}:${minute}`;
}

function toDayNumber(date) {
  const match = DATE_PATTERN.exec(date);
  if (!match) throw new TypeError(`Not a business date: ${date}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY_MS;
}

function fromDayNumber(dayNumber) {
  const utc = new Date(dayNumber * DAY_MS);
  const year = String(utc.getUTCFullYear()).padStart(4, '0');
  const month = String(utc.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}-${String(utc.getUTCDate()).padStart(2, '0')}`;
}

/** True only for real calendar dates: 2026-02-30 is refused. */
export function isBusinessDate(value) {
  return typeof value === 'string'
    && DATE_PATTERN.test(value)
    && value >= '2000-01-01' && value <= '2199-12-31'
    && fromDayNumber(toDayNumber(value)) === value;
}

export function isClockTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function addDays(date, days) {
  return fromDayNumber(toDayNumber(date) + days);
}

/** Days from one date to another: 1st to 3rd is 2. */
export function daysBetween(from, to) {
  return toDayNumber(to) - toDayNumber(from);
}

/** Calendar days covered when both ends count: 1st to 3rd is 3 (PC-20). */
export function inclusiveDays(from, to) {
  return daysBetween(from, to) + 1;
}

export function maxDate(a, b) {
  return a >= b ? a : b;
}

export function minDate(a, b) {
  return a <= b ? a : b;
}

/** 0 = Sunday. */
export function weekdayOf(date) {
  return new Date(toDayNumber(date) * DAY_MS).getUTCDay();
}

export function monthOf(date) {
  return date.slice(0, 7);
}

export function isMonth(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function monthStart(month) {
  return `${month}-01`;
}

export function monthEnd(month) {
  return addDays(monthStart(addMonths(month, 1)), -1);
}

/** Shifts a `YYYY-MM` month. */
export function addMonths(month, count) {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count;
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** The UTC timestamp at which a business date begins, for comparing dates with timestamps. */
export function startOfDay(date) {
  return new Date(toDayNumber(date) * DAY_MS - COLOMBO_OFFSET_MS).toISOString();
}

/** 2026-12-08 -> "8 Dec 2026". */
export function formatDate(date) {
  if (!date) return '';
  const [year, month, day] = date.split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** 2026-12-08 -> "Tue 8 Dec 2026". */
export function formatDateWithDay(date) {
  return date ? `${WEEKDAYS[weekdayOf(date)]} ${formatDate(date)}` : '';
}

/** "8 - 10 Dec 2026", "30 Dec 2026 - 2 Jan 2027". */
export function formatDateRange(from, to) {
  if (!from || !to) return formatDate(from || to);
  if (from === to) return formatDate(from);
  if (monthOf(from) === monthOf(to)) return `${Number(from.slice(8))} – ${formatDate(to)}`;
  if (from.slice(0, 4) === to.slice(0, 4)) {
    return `${formatDate(from).replace(/ \d{4}$/, '')} – ${formatDate(to)}`;
  }
  return `${formatDate(from)} – ${formatDate(to)}`;
}

/** 2026-12 -> "December 2026". */
export function formatMonth(month) {
  return `${MONTHS_LONG[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** 2026-12 -> "Dec". */
export function formatMonthShort(month) {
  return MONTHS[Number(month.slice(5, 7)) - 1];
}

/** "16:30" -> "4:30 PM". */
export function formatTime(time) {
  if (!time) return '';
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}:${time.slice(3, 5)} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** UTC timestamp -> "8 Dec 2026, 4:30 PM" in Colombo. */
export function formatTimestamp(timestamp) {
  if (!timestamp) return '';
  const instant = new Date(timestamp);
  return `${formatDate(toBusinessDate(instant))}, ${formatTime(toBusinessTime(instant))}`;
}
