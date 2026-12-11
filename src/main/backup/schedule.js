import { addDays, toBusinessDate, toBusinessTime } from '../../shared/dates.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** A negative difference means that the clock was set back. Then do not wait: back up now. */
function elapsed(from, to) {
  const difference = to.getTime() - new Date(from).getTime();
  return difference < 0 ? Infinity : difference;
}

const stampOf = (instant) => `${toBusinessDate(instant)} ${toBusinessTime(instant)}`;

/** Compares office clock readings as text, so no time zone arithmetic is needed (S-11). */
function dailyTimePassed(since, now, dailyTime) {
  const today = toBusinessDate(now);
  const lastDue = toBusinessTime(now) >= dailyTime ? today : addDays(today, -1);
  return stampOf(new Date(since)) <= `${lastDue} ${dailyTime}`;
}

/**
 * Says which backup is due now, or null. It compares clock readings and keeps no timer of
 * its own, so hours of sleep or a wrong clock cannot make it miss a backup.
 *
 * @param {object} state
 * @param {{first: string, last: string}|null} state.waiting first and last change not backed up yet
 * @param {string|null} state.failedAt when the last automatic attempt failed
 */
export function dueBackup({ now, waiting, failedAt }, { quietMinutes, maxDelayMinutes, dailyTime }) {
  if (!waiting) return null;
  if (failedAt && elapsed(failedAt, now) < maxDelayMinutes * MINUTE_MS) return null;
  if (dailyTimePassed(waiting.first, now, dailyTime)) return 'daily';
  const quiet = elapsed(waiting.last, now) >= quietMinutes * MINUTE_MS;
  return quiet || elapsed(waiting.first, now) >= maxDelayMinutes * MINUTE_MS ? 'change' : null;
}

/** At the start: changes exist, and the computer was off at the daily time or for over a day (BK-04). */
export function dueAtStart({ now, waiting, lastSuccessAt }, { dailyTime }) {
  if (!waiting) return false;
  return isOlderThanDay(lastSuccessAt, now) || dailyTimePassed(waiting.first, now, dailyTime);
}

export const isOlderThanDay = (lastSuccessAt, now) => lastSuccessAt !== null && elapsed(lastSuccessAt, now) > DAY_MS;

export const minutesSince = (from, now) => elapsed(from, now) / MINUTE_MS;
