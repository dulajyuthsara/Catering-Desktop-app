import { addDays, maxDate } from '../../shared/dates.js';

/**
 * The one availability calculation (I-05, I-13). Pure: the caller loads the rows.
 *
 *   pool        = units on hand + units out with any customer (damaged excluded)
 *   demand(day) = units still out on that day + units reserved but not yet sent
 *   available   = pool - the highest demand on any requested day
 *
 * Overlapping bookings are never added up: two bookings that overlap the request but
 * not each other can use the same units. Each unit is counted once, as `out` or as
 * `remaining`, so sending a reserved unit changes nothing here.
 *
 * PC-20 (the client, 2026-12-11): equipment that comes back on a day may go out again that
 * day. Each day has two halves: the morning, when equipment comes back, and the rest of the
 * day, when it goes out. A booking holds its units from the second half of its first day to
 * the morning of its last day, so a booking that ends on a day and one that starts on it do
 * not overlap. A one-day booking holds the second half of its day. A day's figure is what
 * can go out on it; a period is worth its worst day, the last day not counted when the
 * period is longer than one day (it is a return morning).
 *
 * @typedef {object} Commitment  one booking's hold on one item
 * @property {number} bookingId
 * @property {string} from       first occupied day
 * @property {string} to         last day, held until its morning (PC-20)
 * @property {number} out        sent and not yet returned or confirmed lost
 * @property {number} [missing]  the part of `out` reported missing after the last collection
 * @property {number} remaining  reserved and not yet sent; 0 unless confirmed
 */

/**
 * Sorts after every real date. Overdue units have no known return date (I-13), and
 * neither have missing ones: they come back only when somebody brings them (I-10).
 */
const NO_END = '9999-12-31';

/**
 * PC-20: the halves of a day, as text that sorts in time order: `2026-12-10a` (the morning,
 * when equipment comes back) comes before `2026-12-10b` (when it goes out).
 */
const morning = (date) => `${date}a`;
const sending = (date) => `${date}b`;
const dateOf = (slot) => slot.slice(0, 10);
const NO_END_SLOT = sending(NO_END);

/** From the second half of the first day to the morning of the last; a one-day hold keeps its second half. */
const held = (from, to) => ({ from: sending(from), to: to > from ? morning(to) : sending(from) });

function demandIntervals(commitment, today) {
  const intervals = [];
  const missing = commitment.missing ?? 0;
  const expected = commitment.out - missing;
  // Units already with the customer hold this morning too, and until they are due back, as if not yet sent.
  // On the day they are due and still out, they are not back yet, so they hold the rest of today too (P10-R2).
  if (expected > 0) {
    const due = today > commitment.to ? NO_END_SLOT : today === commitment.to ? sending(today) : held(commitment.from, commitment.to).to;
    intervals.push({
      bookingId: commitment.bookingId,
      from: morning(today),
      to: due,
      quantity: expected,
    });
  }
  if (missing > 0) intervals.push({ bookingId: commitment.bookingId, from: morning(today), to: NO_END_SLOT, quantity: missing });
  if (commitment.remaining > 0 && commitment.to >= today) {
    intervals.push({ bookingId: commitment.bookingId, ...held(maxDate(commitment.from, today), commitment.to), quantity: commitment.remaining });
  }
  return intervals;
}

const demandOn = (intervals, slot) => intervals.reduce(
  (total, interval) => (interval.from <= slot && slot <= interval.to ? total + interval.quantity : total), 0,
);

/** Demand rises only when an interval begins, so only those halves need testing. */
function candidateSlots(intervals, from, to) {
  const slots = new Set([from]);
  for (const interval of intervals) if (interval.from > from && interval.from <= to) slots.add(interval.from);
  return [...slots].sort();
}

export function poolOf(onHand, commitments) {
  return commitments.reduce((total, commitment) => total + commitment.out, onHand);
}

/**
 * How many units can be promised for every day from `from` to `to`.
 * `available` may be negative when the item is already over-committed.
 */
export function availabilityFor({ onHand, commitments, from, to, today }) {
  const start = maxDate(from, today);
  const pool = poolOf(onHand, commitments);
  if (start > to) return { checked: false, pool, peak: 0, peakDate: null, available: pool, holders: [] };

  const intervals = commitments.flatMap((commitment) => demandIntervals(commitment, today));
  const period = held(start, to);
  let peak = -1;
  let peakSlot = period.from;
  for (const slot of candidateSlots(intervals, period.from, period.to)) {
    const demand = demandOn(intervals, slot);
    if (demand > peak) {
      peak = demand;
      peakSlot = slot;
    }
  }
  return {
    checked: true,
    pool,
    peak,
    peakDate: dateOf(peakSlot),
    available: pool - peak,
    holders: holdersOn(intervals, peakSlot),
  };
}

function holdersOn(intervals, slot) {
  const byBooking = new Map();
  for (const interval of intervals) {
    if (interval.from <= slot && slot <= interval.to) {
      byBooking.set(interval.bookingId, (byBooking.get(interval.bookingId) ?? 0) + interval.quantity);
    }
  }
  return [...byBooking].map(([bookingId, quantity]) => ({ bookingId, quantity }));
}

/**
 * Whether one booking's own need fits beside everyone else's.
 *
 * `own.out` units are already with this customer and stay in the pool, so an amended
 * booking needs `out + remaining`, not its full new quantity. The comparison is made
 * day by day, because units already out may be held on days outside the new period.
 */
export function assessRequest({ onHand, others, own, today }) {
  const ownOut = own.out ?? 0;
  const requested = ownOut + own.remaining;
  const start = maxDate(own.from, today);
  const pool = poolOf(onHand, others) + ownOut;
  if (start > own.to && ownOut === 0) {
    // AV-16: a period that is already over cannot be short of anything.
    return { checked: false, pool, committed: 0, available: pool, requested, short: 0, peakDate: null, holders: [] };
  }

  const otherIntervals = others.flatMap((commitment) => demandIntervals(commitment, today));
  const ownIntervals = demandIntervals({ ...own, bookingId: 0, out: ownOut }, today);
  const fromDay = ownOut > 0 ? today : start;
  const period = held(fromDay, maxDate(own.to, fromDay));

  let worst = null;
  for (const slot of candidateSlots([...otherIntervals, ...ownIntervals], period.from, period.to)) {
    const committed = demandOn(otherIntervals, slot);
    const needed = demandOn(ownIntervals, slot);
    const excess = committed + needed - pool;
    if (!worst || excess > worst.excess) worst = { slot, committed, needed, excess };
  }
  return {
    checked: true,
    pool,
    committed: worst.committed,
    available: pool - worst.committed,
    requested: worst.needed,
    short: Math.max(0, worst.excess),
    peakDate: dateOf(worst.slot),
    holders: holdersOn(otherIntervals, worst.slot),
  };
}

/**
 * Days from today on which confirmed demand is greater than the pool, joined into
 * periods. This finds accepted overrides, and also shortages nobody chose: overdue
 * equipment, damage, losses and stock corrections.
 *
 * A day is short when what must go out or stay out on it is more than the pool (PC-20). Its
 * morning never is on its own: what is still out that morning was also out the day before,
 * and this morning's units are all in the pool.
 */
export function findConflicts({ onHand, commitments, today }) {
  const pool = poolOf(onHand, commitments);
  const intervals = commitments.flatMap((commitment) => demandIntervals(commitment, today));
  const boundaries = new Set();
  for (const interval of intervals) {
    boundaries.add(dateOf(interval.from));
    // The first day whose second half is no longer held.
    if (interval.to !== NO_END_SLOT) boundaries.add(interval.to.endsWith('a') ? dateOf(interval.to) : addDays(dateOf(interval.to), 1));
  }
  const days = [...boundaries].sort();
  const conflicts = [];
  days.forEach((day, index) => {
    const demand = demandOn(intervals, sending(day));
    if (demand <= pool) return;
    const until = index + 1 < days.length ? addDays(days[index + 1], -1) : null;
    const holders = holdersOn(intervals, sending(day));
    const last = conflicts.at(-1);
    if (last && last.to !== null && addDays(last.to, 1) === day) {
      last.to = until;
      if (demand - pool > last.short) Object.assign(last, { short: demand - pool, peakDate: day, demand });
      for (const holder of holders) {
        const known = last.holders.find((entry) => entry.bookingId === holder.bookingId);
        if (!known) last.holders.push(holder);
        else known.quantity = Math.max(known.quantity, holder.quantity);
      }
    } else {
      conflicts.push({ from: day, to: until, peakDate: day, pool, demand, short: demand - pool, holders });
    }
  });
  return conflicts;
}
