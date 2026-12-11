import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { assessRequest, availabilityFor, findConflicts } from '../../src/main/domain/availability.js';
import { addDays, daysBetween } from '../../src/shared/dates.js';

const day = (number) => `2026-12-${String(number).padStart(2, '0')}`;
const hold = (bookingId, from, to, { out = 0, missing = 0, remaining = 0 }) => ({ bookingId, from: day(from), to: day(to), out, missing, remaining });

/**
 * 200 plates. A = 80 on days 1-4, B = 70 on days 3-6, C = 60 on days 5-8. A and B share days 3
 * and 4, B and C days 5 and 6. A last day is a return morning, so it is shared without overlap (PC-20).
 */
const A = hold(1, 1, 4, { remaining: 80 });
const B = hold(2, 3, 6, { remaining: 70 });
const C = hold(3, 5, 8, { remaining: 60 });
const check = (onHand, commitments, from, to, today = 1) => availabilityFor({
  onHand, commitments, from: day(from), to: day(to), today: day(today),
});

describe('availability by peak simultaneous demand (I-05)', () => {
  test('AV-01: overlapping bookings are not added up', () => {
    const result = check(200, [A, B, C], 1, 8);
    assert.equal(result.available, 50);
    assert.equal(result.peakDate, day(3));
    assert.deepEqual(result.holders, [{ bookingId: 1, quantity: 80 }, { bookingId: 2, quantity: 70 }]);
  });

  test('AV-02: sending out a booking changes nothing, because each unit counts once', () => {
    assert.equal(check(120, [hold(1, 1, 4, { out: 80 }), B, C], 1, 8).available, 50);
  });

  test('AV-03: nor does sending out part of it', () => {
    assert.equal(check(150, [hold(1, 1, 4, { out: 50, remaining: 30 }), B, C], 1, 8).available, 50);
  });

  test('AV-04: an early return frees the units', () => {
    assert.equal(check(200, [B, C], 2, 8, 2).available, 70);
  });

  test('AV-05, I-13: overdue units have no return date and can make a later booking short', () => {
    const result = check(120, [hold(1, 1, 4, { out: 80 }), B, C], 5, 8, 5);
    assert.equal(result.available, -10);
    assert.equal(result.peakDate, day(5));
  });

  test('I-10, I-13: units reported missing have no return date either, also before the planned one', () => {
    // 10 are out until day 3. On day 2, 4 of them were reported missing on the last collection.
    const result = check(190, [hold(1, 1, 3, { out: 10, missing: 4 })], 5, 6, 2);
    assert.deepEqual([result.pool, result.available], [200, 196]);
    assert.equal(findConflicts({ onHand: 0, commitments: [hold(1, 1, 3, { out: 10, missing: 4 }), hold(2, 5, 5, { remaining: 8 })], today: day(2) })[0].short, 2);
  });

  test('AV-06 and AV-07: damaged or lost units leave the pool', () => {
    assert.equal(check(190, [B, C], 4, 8, 4).available, 60);
  });

  test('AV-08: a cancelled booking keeps only what is still out', () => {
    assert.equal(check(150, [hold(1, 1, 4, { out: 50 }), B, C], 1, 8).available, 70);
  });

  test("AV-09: the client's example, 200 owned, 150 booked, 100 requested", () => {
    const result = assessRequest({
      onHand: 200, others: [hold(1, 10, 10, { remaining: 150 })],
      own: { from: day(10), to: day(10), remaining: 100 }, today: day(1),
    });
    assert.deepEqual(
      { total: result.pool, committed: result.committed, available: result.available, requested: result.requested, short: result.short },
      { total: 200, committed: 150, available: 50, requested: 100, short: 50 },
    );
  });

  test('AV-10 and AV-11, PC-20: units back on the morning of the last day may go out that day', () => {
    assert.equal(check(200, [A], 3, 4).available, 120, 'day 3 is shared');
    assert.equal(check(200, [A], 4, 5).available, 200, 'A comes back on the morning of day 4');
    assert.equal(check(200, [A], 4, 4).available, 200, 'and a one-day event on day 4 can have them');
    assert.equal(check(200, [A], 2, 4).available, 120, 'two bookings coming back on the same morning overlap');
    assert.equal(check(200, [hold(1, 4, 4, { remaining: 80 })], 4, 6).available, 120, 'a one-day event holds its day');
    assert.equal(check(200, [hold(1, 4, 4, { remaining: 80 })], 2, 4).available, 200, 'and it goes out after the morning returns');
    assert.equal(check(120, [hold(1, 4, 4, { out: 80 })], 4, 4, 4).available, 120, 'sent on its day, it still holds that day (AV-02)');
    assert.equal(check(120, [hold(1, 1, 4, { out: 80 })], 4, 4, 2).available, 200, 'planned ahead: due back on the morning of day 4');
    assert.equal(check(120, [hold(1, 1, 4, { out: 80 })], 4, 4, 4).available, 120, 'on day 4 and still out: not back yet (P10-R2)');
    const sameDay = assessRequest({ onHand: 0, others: [hold(1, 1, 4, { out: 80 })], own: { from: day(4), to: day(6), remaining: 80 }, today: day(2) });
    assert.equal(sameDay.short, 0, 'all 80 come back on day 4 and go out again on day 4');
  });

  test('AV-16: a period that is over is not checked', () => {
    assert.equal(check(200, [A], 1, 2, 9).checked, false);
    assert.equal(assessRequest({
      onHand: 0, others: [], own: { from: day(1), to: day(2), remaining: 500 }, today: day(9),
    }).short, 0);
  });

  test('a period that began in the past is checked from today', () => {
    assert.equal(check(200, [A, B], 1, 8, 5).available, 130);
  });
});

describe('amending a booking', () => {
  test('AV-15: needs what is out plus what is still to send, not the whole new quantity', () => {
    // Booked 50, sent 30, 10 returned, changed to 60: 20 out + 30 to send.
    const own = { from: day(1), to: day(5), out: 20, remaining: 30 };
    const result = assessRequest({ onHand: 30, others: [], own, today: day(2) });
    assert.equal(result.requested, 50);
    assert.equal(result.pool, 50);
    assert.equal(result.short, 0);
    assert.equal(assessRequest({ onHand: 29, others: [], own, today: day(2) }).short, 1);
  });

  test('compares day by day when units are out before the new period begins', () => {
    // 100 owned. Own: 40 out now and 40 more from day 6. Another booking needs 60 on days 2-4.
    const result = assessRequest({
      onHand: 60, others: [hold(2, 2, 4, { remaining: 60 })],
      own: { from: day(6), to: day(8), out: 40, remaining: 40 }, today: day(1),
    });
    assert.equal(result.short, 0, 'the other booking has finished before the extra units are needed');
  });
});

describe('finding conflicts', () => {
  test('names the period, the shortage and the bookings involved', () => {
    const conflicts = findConflicts({ onHand: 100, commitments: [A, B, C], today: day(1) });
    assert.deepEqual(conflicts.map(({ from, to, short, peakDate }) => ({ from, to, short, peakDate })), [
      { from: day(3), to: day(3), short: 50, peakDate: day(3) },
      { from: day(5), to: day(5), short: 30, peakDate: day(5) },
    ]);
    assert.deepEqual(conflicts[0].holders.map((holder) => holder.bookingId), [1, 2]);
  });

  test('overdue equipment puts a booking at risk although nobody changed it', () => {
    const conflicts = findConflicts({ onHand: 120, commitments: [hold(1, 1, 4, { out: 80 }), B, C], today: day(5) });
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].short, 10);
    assert.deepEqual([conflicts[0].from, conflicts[0].to], [day(5), day(5)]);
  });

  test('no conflict when demand only equals the pool', () => {
    assert.deepEqual(findConflicts({ onHand: 150, commitments: [A, B], today: day(1) }), []);
  });
});

/**
 * Whether a period from `from` to `to` holds this half of `date` (PC-20): the morning ('a', when
 * equipment comes back) or the rest of the day ('b', when it goes out). A period holds the second
 * half of its first day, whole days between, and the morning of its last; a one-day period only
 * the second half of its day.
 */
function holds(from, to, date, half) {
  if (from === to) return date === from && half === 'b';
  return (date === from && half === 'b') || (date > from && date < to) || (date === to && half === 'a');
}

/** A slow and obvious count: walk every half day of the period and every booking. */
function bruteForce({ onHand, commitments, from, to, today }) {
  const pool = onHand + commitments.reduce((sum, entry) => sum + entry.out, 0);
  const start = from < today ? today : from;
  let lowest = Infinity;
  for (let date = start; date <= to; date = addDays(date, 1)) {
    for (const half of ['a', 'b']) {
      if (!holds(start, to, date, half)) continue;
      let used = 0;
      for (const entry of commitments) {
        const missing = entry.missing ?? 0;
        // Units with the customer: until the morning they are due, or for ever when late (I-13).
        if (entry.out - missing > 0 && (today > entry.to || date < entry.to || (date === entry.to && (half === 'a' || entry.from === entry.to || today === entry.to)))) used += entry.out - missing;
        used += missing;
        if (entry.to >= today && holds(entry.from < today ? today : entry.from, entry.to, date, half)) used += entry.remaining;
      }
      lowest = Math.min(lowest, pool - used);
    }
  }
  return lowest;
}

function randomSource(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
  return (min, max) => min + Math.floor(next() * (max - min + 1));
}

test('randomized: the engine equals a day-by-day count', () => {
  for (let seed = 1; seed <= 3_000; seed += 1) {
    const random = randomSource(seed);
    const start = '2026-12-20'; // the period crosses a year end
    const today = addDays(start, random(0, 12));
    const commitments = Array.from({ length: random(0, 9) }, (_, index) => {
      const from = addDays(start, random(-5, 20));
      const to = addDays(from, random(0, 7));
      const out = random(0, 1) * random(0, 60);
      return { bookingId: index + 1, from, to, out, missing: random(0, 1) * random(0, out), remaining: to >= today ? random(0, 60) : 0 };
    });
    const from = addDays(start, random(0, 20));
    const to = addDays(from, random(0, 7));
    const onHand = random(0, 200);
    const input = { onHand, commitments, from, to, today };
    const result = availabilityFor(input);
    if (to < today) {
      assert.equal(result.checked, false, `seed ${seed}`);
      continue;
    }
    assert.equal(result.available, bruteForce(input), `seed ${seed}`);

    const requested = random(1, 150);
    const request = assessRequest({ onHand, others: commitments, own: { from, to, remaining: requested }, today });
    assert.equal(request.short, Math.max(0, requested - result.available), `seed ${seed}`);

    // Every day reported as a conflict must really be short, and no other day.
    const conflicts = findConflicts({ onHand, commitments, today });
    for (let offset = 0; offset < 40; offset += 1) {
      const date = addDays(today, offset);
      const free = bruteForce({ onHand, commitments, from: date, to: date, today });
      const reported = conflicts.find((conflict) => conflict.from <= date && (conflict.to === null || date <= conflict.to));
      assert.equal(Boolean(reported), free < 0, `seed ${seed}, ${date}, ${daysBetween(today, date)} days ahead`);
      if (reported) assert.ok(reported.short >= -free, `seed ${seed}`);
    }
  }
});
