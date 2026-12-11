import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { addDays } from '../../src/shared/dates.js';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

/**
 * Months of random office work through the real registry. After every step the stored
 * records must reconcile, and the availability engine must agree with a plain count of
 * each day that shares no code with it. A failure prints the seed and the steps, so it can be repeated.
 */
const SEEDS = [11, 2026, 70_707];
const STEPS = 400;
const WINDOW = 14;

function randomFrom(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6D2B79F5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
  const between = (low, high) => low + Math.floor(next() * (high - low + 1));
  return { between, chance: (share) => next() < share, pick: (list) => list[between(0, list.length - 1)] };
}

/**
 * Units that can go out on one day, counted from the raw rows. PC-20: units due back that day come
 * back in the morning first, so they count as free; a one-day booking holds its own day.
 */
function countFree(db, itemId, day, today) {
  const { on_hand_qty: onHand } = db.prepare('SELECT on_hand_qty FROM items WHERE id = ?').get(itemId);
  const lines = db.prepare(`SELECT b.status, b.dispatch_date AS f, b.return_date AS t, bi.quantity AS q, bi.dispatched_qty AS s,
      bi.returned_good_qty + bi.returned_damaged_qty + bi.lost_qty AS back,
      (SELECT IFNULL(SUM(quantity - found_qty - confirmed_lost_qty), 0) FROM item_losses
        WHERE booking_item_id = bi.id AND type = 'missing' AND voided_at IS NULL) AS missing
    FROM booking_items AS bi JOIN bookings AS b ON b.id = bi.booking_id WHERE bi.item_id = ?`).all(itemId);
  let pool = onHand;
  let needed = 0;
  for (const line of lines) {
    const out = line.s - line.back;
    pool += out;
    const isLate = line.t < today;
    // Missing units come back only when somebody brings them, whatever the date (I-10).
    if (out - line.missing > 0 && (isLate || day < line.t || (day === line.t && (line.f === line.t || line.t === today)))) needed += out - line.missing;
    needed += line.missing;
    const start = line.f > today ? line.f : today;
    if (line.status === 'confirmed' && line.t >= today && day >= start && (day < line.t || day === start)) needed += line.q - line.s;
  }
  return pool - needed;
}

/** What the customer owes, added up from the raw entries. */
function countOwed(db, booking) {
  const sum = (sql) => db.prepare(sql).get(booking.id).n ?? 0;
  const counts = ['confirmed', 'completed'].includes(booking.status);
  const charges = sum("SELECT SUM(amount_cents) AS n FROM booking_adjustments WHERE booking_id = ? AND type IN ('replacement_charge', 'cancellation_charge')");
  const found = sum("SELECT SUM(amount_cents) AS n FROM booking_adjustments WHERE booking_id = ? AND type IN ('recovery_credit', 'charge_credit')");
  const reduced = sum("SELECT SUM(amount_cents) AS n FROM booking_adjustments WHERE booking_id = ? AND type = 'price_credit'");
  const received = sum(`SELECT SUM(CASE WHEN type IN ('payment', 'refund_reversal') THEN amount_cents ELSE -amount_cents END) AS n
    FROM payments WHERE booking_id = ?`);
  return (counts ? booking.contract_total_cents - reduced : 0) + charges - found - received;
}

/** One thing staff might do. Each returns the channel and input, or null when it makes no sense now. */
function createActions({ app, random, items, customers }) {
  const { between, chance, pick } = random;
  const bookings = (where) => app.db.prepare(`SELECT b.id, b.version, o.out_qty, o.remaining_qty, v.received_cents, v.outstanding_cents
    FROM bookings AS b JOIN v_booking_operations AS o ON o.booking_id = b.id JOIN v_booking_balances AS v ON v.booking_id = b.id WHERE ${where}`).all();
  const lines = (id) => app.db.prepare('SELECT * FROM booking_items WHERE booking_id = ? AND quantity > 0').all(id);
  /** Accepts any shortage. The service still records each short item with its figures (I-06). */
  const anyShortage = () => ({ reason: 'Hiring more', seen: items.map((itemId) => ({ itemId, shortQty: 1_000 })) });
  const losses = (where) => app.db.prepare(`SELECT * FROM item_losses WHERE voided_at IS NULL AND ${where}`).all();
  const some = (list) => (list.length > 0 ? pick(list) : null);
  const today = () => app.context.today();
  const trip = (bookingId) => ({ requestId: newRequest(), bookingId, tripDate: today(), tripTime: null, responsiblePerson: '', vehicle: '', notes: '' });
  const money = (bookingId, amountCents) => ({ requestId: newRequest(), bookingId, amountCents, entryDate: today(), method: 'cash', reference: '', notes: '' });

  return {
    draft() {
      const start = addDays(today(), between(0, 10));
      const chosen = items.filter(() => chance(0.6));
      return ['bookings:saveDraft', {
        requestId: newRequest(),
        ...make.bookingInput({
          customerId: pick(customers), eventDate: start, rentalStart: start, rentalEnd: addDays(start, between(0, 4)),
          rentals: chosen.map((itemId) => make.rental(itemId, between(1, 70))), transportChargeCents: between(0, 3) * 10_000,
        }),
      }];
    },
    confirm() {
      const draft = some(bookings("b.status = 'draft'"));
      return draft && ['bookings:confirm', { id: draft.id, version: draft.version, override: null }];
    },
    confirmShort() {
      const draft = some(bookings("b.status = 'draft'"));
      return draft && ['bookings:confirm', { id: draft.id, version: draft.version, override: anyShortage() }];
    },
    amend() {
      const booking = some(bookings("b.status = 'confirmed'"));
      if (!booking) return null;
      const full = app.services.bookings.get(booking.id);
      const end = chance(0.3) ? addDays(full.rentalEnd, between(-1, 2)) : full.rentalEnd;
      return ['bookings:amend', {
        id: booking.id, version: full.version, override: chance(0.5) ? anyShortage() : null,
        ...make.bookingInput({
          customerId: full.customerId, eventName: full.eventName, eventDate: full.eventDate, requiredTime: full.requiredTime,
          rentalStart: full.rentalStart, rentalEnd: end, transportChargeCents: full.transportChargeCents,
          rentals: full.rentals.map((line) => make.rental(line.itemId, Math.max(1, line.quantity + between(-8, 8)), line.unitPriceCents)),
        }),
      }];
    },
    /** What staff do when part was never sent: reduce the booking to what went out, so it can be completed. */
    trim() {
      const booking = some(bookings("b.status = 'confirmed' AND o.remaining_qty > 0 AND o.dispatched_qty > 0"));
      if (!booking) return null;
      const full = app.services.bookings.get(booking.id);
      return ['bookings:amend', {
        id: booking.id, version: full.version, override: null,
        ...make.bookingInput({
          customerId: full.customerId, eventName: full.eventName, eventDate: full.eventDate, requiredTime: full.requiredTime,
          rentalStart: full.rentalStart, rentalEnd: full.rentalEnd, transportChargeCents: full.transportChargeCents,
          rentals: full.rentals.filter((line) => line.dispatchedQty > 0).map((line) => make.rental(line.itemId, line.dispatchedQty, line.unitPriceCents)),
        }),
      }];
    },
    complete() {
      const booking = some(bookings("b.status = 'confirmed' AND o.out_qty = 0 AND o.remaining_qty = 0"));
      return booking && ['bookings:complete', { id: booking.id, version: booking.version }];
    },
    reopen() {
      const booking = some(bookings("b.status = 'completed'"));
      return booking && ['bookings:reopen', { id: booking.id, version: booking.version, reason: 'Charge found later' }];
    },
    dispatch() {
      const booking = some(bookings("b.status = 'confirmed' AND o.remaining_qty > 0"));
      if (!booking) return null;
      const chosen = lines(booking.id).filter((line) => line.quantity > line.dispatched_qty);
      return ['rentals:recordDispatch', {
        ...trip(booking.id), lines: chosen.map((line) => ({ lineId: line.id, quantity: between(1, line.quantity - line.dispatched_qty + (chance(0.1) ? 5 : 0)) })),
      }];
    },
    collect() {
      const booking = some(bookings('o.out_qty > 0'));
      if (!booking) return null;
      const chosen = lines(booking.id).filter((line) => line.out_qty > 0).map((line) => {
        const goodQty = between(0, line.out_qty);
        const damagedQty = chance(0.3) ? between(0, line.out_qty - goodQty + (chance(0.1) ? 3 : 0)) : 0;
        return { lineId: line.id, goodQty, damagedQty };
      }).filter((line) => line.goodQty + line.damagedQty > 0);
      return ['rentals:recordReturn', { ...trip(booking.id), lines: chosen, isFinalCollection: chance(0.4), deadlineOn: null }];
    },
    correctDispatch() {
      const row = some(app.db.prepare(`SELECT t.id, ti.booking_item_id, ti.quantity FROM dispatch_trips AS t
        JOIN dispatch_trip_items AS ti ON ti.trip_id = t.id WHERE t.corrects_trip_id IS NULL`).all());
      return row && ['rentals:correctDispatch', {
        requestId: newRequest(), tripId: row.id, reason: 'Recount', lines: [{ lineId: row.booking_item_id, quantity: Math.max(0, row.quantity + between(-6, 4)) }],
      }];
    },
    correctReturn() {
      const row = some(app.db.prepare(`SELECT t.id, ti.* FROM return_trips AS t
        JOIN return_trip_items AS ti ON ti.trip_id = t.id WHERE t.corrects_trip_id IS NULL`).all());
      return row && ['rentals:correctReturn', {
        requestId: newRequest(), tripId: row.trip_id, reason: 'Recount',
        lines: [{ lineId: row.booking_item_id, goodQty: Math.max(0, row.good_qty + between(-5, 5)), damagedQty: Math.max(0, row.damaged_qty + between(-2, 2)) }],
      }];
    },
    lose() {
      const line = some(app.db.prepare('SELECT * FROM booking_items WHERE out_qty > 0').all());
      return line && ['rentals:confirmLost', {
        requestId: newRequest(), bookingId: line.booking_id, lineId: line.id, missingId: null, quantity: between(1, Math.min(4, line.out_qty)),
        decision: pick(['charge', 'waive', 'later']), reason: 'Not found',
      }];
    },
    charge() {
      const loss = some(losses("charge_status = 'pending'"));
      return loss && ['rentals:chargeLoss', { requestId: newRequest(), lossId: loss.id }];
    },
    recover() {
      const loss = some(losses("type = 'lost' AND recovered_qty < quantity"));
      return loss && ['rentals:recoverLoss', { requestId: newRequest(), lossId: loss.id, goodQty: 1, damagedQty: chance(0.3) ? 1 : 0, reason: 'Found' }];
    },
    mend() {
      const loss = some(losses("type = 'damaged' AND repaired_qty + written_off_qty < quantity"));
      if (!loss) return null;
      const [type, quantity] = [pick(['repair', 'write_off']), 1];
      return chance(0.5) ? ['rentals:resolveDamage', { requestId: newRequest(), lossId: loss.id, action: type, quantity, reason: 'Checked' }]
        : ['items:adjustStock', { requestId: newRequest(), itemId: loss.item_id, type, quantity, reason: 'Checked' }];
    },
    cancel() {
      const booking = some(bookings("b.status IN ('draft', 'confirmed')"));
      return booking && ['bookings:cancel', {
        requestId: newRequest(), id: booking.id, version: booking.version, reason: 'Called off', chargeCents: chance(0.4) ? between(1, 80_000) : 0,
      }];
    },
    creditCharge() {
      const charge = some(app.db.prepare(`SELECT a.id, a.amount_cents - (SELECT IFNULL(SUM(c.amount_cents), 0) FROM booking_adjustments AS c
        WHERE c.credits_id = a.id) AS open_cents FROM booking_adjustments AS a WHERE a.type IN ('replacement_charge', 'cancellation_charge')`).all());
      return charge && ['payments:creditCharge', {
        requestId: newRequest(), adjustmentId: charge.id, amountCents: between(1, Math.max(1, charge.open_cents) + (chance(0.1) ? 500 : 0)), reason: 'Goodwill',
      }];
    },
    pay() {
      const booking = some(bookings("b.status <> 'draft' AND v.outstanding_cents > 0"));
      return booking && ['payments:record', {
        ...money(booking.id, between(1, booking.outstanding_cents + (chance(0.1) ? 500 : 0))), chequeNumber: '', chequeBank: '', keepExtra: chance(0.5),
      }];
    },
    refund() {
      const booking = some(bookings('v.received_cents > 0'));
      return booking && ['payments:refund', { ...money(booking.id, between(1, booking.received_cents)), reason: 'Agreed' }];
    },
    reverse() {
      const entry = some(app.db.prepare('SELECT id FROM payments').all());
      return entry && ['payments:reverse', { requestId: newRequest(), paymentId: entry.id, reason: 'Mistake' }];
    },
  };
}

/** Refusals that are a correct answer to a random request. Anything else is a defect. */
const ORDINARY = new Set(['VALIDATION', 'INVALID_STATE', 'STOCK_SHORTAGE', 'NOT_ENOUGH_STOCK', 'OVERPAYMENT']);
/** Common work is listed more often. */
const PLAN = ['draft', 'draft', 'confirm', 'confirm', 'confirm', 'confirmShort', 'dispatch', 'dispatch', 'dispatch', 'collect', 'collect', 'collect',
  'amend', 'amend', 'trim', 'complete', 'complete', 'reopen', 'correctDispatch', 'correctReturn', 'lose', 'charge', 'recover', 'mend', 'cancel',
  'pay', 'pay', 'refund', 'reverse', 'creditCharge'];

describe('randomized office work (ST-01, I-01 to I-13, F-08)', () => {
  for (const seed of SEEDS) {
    test(`seed ${seed}`, async (t) => {
      const app = createTestApp(t);
      const random = randomFrom(seed);
      const items = [await make.item(app, { openingQuantity: 100 }), await make.item(app, { openingQuantity: 60 }), await make.item(app, { openingQuantity: 150 })];
      const customers = [await make.customer(app), await make.customer(app)];
      const actions = createActions({ app, random, items, customers });
      const steps = [];
      const done = new Map();
      const refused = new Map();

      try {
        for (let step = 0; step < STEPS; step += 1) {
          if (random.chance(0.15)) app.travel(addDays(app.context.today(), random.between(1, 2)));
          const name = random.pick(PLAN);
          const request = actions[name]();
          if (!request) continue;
          const before = app.fingerprint();
          const result = await app.registry.call(...request);
          steps.push(`${app.context.today()} ${name}: ${result.ok ? 'saved' : result.error.code}`);
          if (result.ok) done.set(name, (done.get(name) ?? 0) + 1);
          else {
            refused.set(name, [...(refused.get(name) ?? []), result.error.code]);
            assert.ok(ORDINARY.has(result.error.code), `${JSON.stringify(result.error)} ${app.errors.at(-1)?.data?.stack ?? ''}`);
            assert.equal(app.fingerprint(), before, 'a refused request changed data');
          }
          verify(app, items);
        }
      } catch (error) {
        error.message = `Seed ${seed}, step ${steps.length}: ${error.message}\n${steps.slice(-12).join('\n')}`;
        throw error;
      }
      for (const name of new Set(PLAN)) {
        assert.ok(done.get(name) > 0, `seed ${seed} never managed to ${name}, so it proves nothing about it. Refused: ${refused.get(name)?.join(', ') ?? 'never tried'}`);
      }
    });
  }
});

function verify(app, items) {
  app.reconcile();
  const today = app.context.today();
  for (const itemId of items) {
    const { onHand, damaged, out, owned } = app.stock(itemId);
    assert.ok(onHand >= 0 && damaged >= 0 && out >= 0 && owned === onHand + damaged + out, 'ST-01');
    const days = app.services.availability.timeline(itemId, { from: today, days: WINDOW });
    const counted = days.map(({ date }) => countFree(app.db, itemId, date, today));
    assert.deepEqual(days.map((day) => day.availableQty), counted, `free units of item ${itemId}`);
    // A whole period is worth its worst day. Its last day is a return morning, so it does not count (PC-20).
    const [item] = app.services.availability.annotate([app.services.items.requireForBooking([itemId]).get(itemId)],
      { from: today, to: addDays(today, WINDOW - 1) });
    assert.equal(item.availableQty, Math.min(...counted.slice(0, WINDOW - 1)));
  }
  for (const booking of app.db.prepare('SELECT * FROM bookings').all()) {
    assert.equal(app.services.bookings.require(booking.id).outstandingCents, countOwed(app.db, booking), `balance of ${booking.ref}`);
  }
}
