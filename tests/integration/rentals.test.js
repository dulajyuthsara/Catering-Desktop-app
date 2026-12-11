import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const DAY = '2026-12-10';
const get = (app, id) => app.call('bookings:get', { id });

/** 200 plates at a replacement price of 450.00, and a confirmed booking for 150. */
async function start(t, { quantity = 150, ...details } = {}) {
  const app = createTestApp(t, { today: DAY });
  const itemId = await make.item(app, { openingQuantity: 200, replacementPriceCents: 45_000, rentalPriceCents: 2_500 });
  const { id } = await make.booking(app, { items: [[itemId, quantity]], ...details });
  const stock = (onHand, out, damaged, owned) => {
    assert.deepEqual(app.stock(itemId), { onHand, damaged, out, owned });
    app.reconcile();
  };
  const losses = async (type) => (await get(app, id)).losses.filter((loss) => !type || loss.type === type);
  const lost = async (amount, details2 = {}) => app.call('rentals:confirmLost', {
    requestId: newRequest(), bookingId: id, lineId: (await make.lineIds(app, id)).get(itemId), missingId: null,
    quantity: amount, decision: 'later', reason: 'Not found', ...details2,
  });
  return { app, itemId, id, stock, losses, lost };
}

describe('sending and collecting (Q11, Q12)', () => {
  test('RL-01: two trips out and two trips back', async (t) => {
    const { app, itemId, id, stock } = await start(t);
    stock(200, 0, 0, 200);
    assert.deepEqual((({ sentQty, remainingQty, outQty }) => [sentQty, remainingQty, outQty])(await make.dispatch(app, id, [[itemId, 100]])), [100, 50, 100]);
    stock(100, 100, 0, 200);
    assert.equal((await get(app, id)).rentalStatus, 'partly_out');
    await make.dispatch(app, id, [[itemId, 50]]);
    stock(50, 150, 0, 200);
    assert.equal((await get(app, id)).rentalStatus, 'out');
    await make.collect(app, id, [[itemId, 90]]);
    stock(140, 60, 0, 200);
    assert.equal((await get(app, id)).rentalStatus, 'partly_returned');
    await make.collect(app, id, [[itemId, 60]]);
    stock(200, 0, 0, 200);
    const booking = await get(app, id);
    assert.deepEqual([booking.rentalStatus, booking.losses, booking.adjustments], ['closed', [], []]);
    assert.deepEqual([booking.trips.dispatches.length, booking.trips.returns.length], [2, 2]);
  });

  test('RL-02: damage, missing, loss and recovery, with the money', async (t) => {
    const { app, itemId, id, stock, losses, lost } = await start(t);
    const rent = 375_000;
    await make.dispatch(app, id, [[itemId, 150]]);
    stock(50, 150, 0, 200);
    await make.collect(app, id, [[itemId, 100]]);
    stock(150, 50, 0, 200);
    const last = await make.collect(app, id, [[itemId, 38, 4]], { isFinalCollection: true });
    stock(188, 8, 4, 200);
    assert.deepEqual([last.missingQty, last.deadlineOn], [8, '2026-12-11']);
    const [[damage], [missing]] = [await losses('damaged'), await losses('missing')];
    assert.deepEqual([damage.chargeStatus, missing.openQty], ['pending', 8]);
    assert.equal((await app.balance(id)).outstanding, rent, 'damage is proposed and not charged by itself (PC-22)');
    await app.call('rentals:chargeLoss', { requestId: newRequest(), lossId: damage.id });
    assert.equal((await app.balance(id)).outstanding, rent + 180_000);

    app.travel('2026-12-11');
    await app.call('rentals:returnMissing', { requestId: newRequest(), lossId: missing.id, goodQty: 3, damagedQty: 0, tripDate: '2026-12-11', notes: '' });
    stock(191, 5, 4, 200);
    await lost(5, { missingId: missing.id, decision: 'charge' });
    stock(191, 0, 4, 195);
    assert.equal((await app.balance(id)).outstanding, rent + 180_000 + 225_000);
    const resolve = (action) => app.call('rentals:resolveDamage', { requestId: newRequest(), lossId: damage.id, action, quantity: 2, reason: 'Checked' });
    await resolve('repair');
    await resolve('write_off');
    stock(193, 0, 0, 193);
    const [loss] = await losses('lost');
    const { creditCents } = await app.call('rentals:recoverLoss', { requestId: newRequest(), lossId: loss.id, goodQty: 2, damagedQty: 0, reason: 'Found in the hall' });
    assert.equal(creditCents, 90_000);
    stock(195, 0, 0, 195);
    const booking = await get(app, id);
    assert.equal(booking.outstandingCents, rent + 315_000);
    assert.deepEqual(booking.adjustments.map((entry) => [entry.type, entry.amountCents]),
      [['replacement_charge', 180_000], ['replacement_charge', 225_000], ['recovery_credit', 90_000]]);
    assert.equal(booking.rentalStatus, 'closed');
  });

  test('RL-03: quantities that cannot be true are refused', async (t) => {
    const { app, itemId, id, stock, losses, lost } = await start(t);
    await app.refuses('rentals:recordDispatch', await make.dispatchInput(app, id, [[itemId, 151]]), 'VALIDATION');
    await make.dispatch(app, id, [[itemId, 100]]);
    await app.refuses('rentals:recordReturn', await make.returnInput(app, id, [[itemId, 101]]), 'VALIDATION');
    await app.refuses('rentals:recordReturn', await make.returnInput(app, id, [[itemId, 60, 41]]), 'VALIDATION');
    await app.refuses('rentals:recordReturn', await make.returnInput(app, id, []), 'VALIDATION');
    await make.collect(app, id, [[itemId, 92]], { isFinalCollection: true });
    const lineId = (await make.lineIds(app, id)).get(itemId);
    const confirmLost = (quantity) => ({ requestId: newRequest(), bookingId: id, lineId, missingId: null, quantity, decision: 'charge', reason: 'Gone' });
    await app.refuses('rentals:confirmLost', confirmLost(9), 'VALIDATION');
    await lost(5, { decision: 'charge' });
    const [loss] = await losses('lost');
    await app.refuses('rentals:chargeLoss', { requestId: newRequest(), lossId: loss.id }, 'INVALID_STATE');
    await app.refuses('rentals:recoverLoss', { requestId: newRequest(), lossId: loss.id, goodQty: 4, damagedQty: 2, reason: 'x' }, 'VALIDATION');
    const [missing] = await losses('missing');
    assert.equal(missing.openQty, 3);
    await app.refuses('rentals:chargeLoss', { requestId: newRequest(), lossId: missing.id }, 'INVALID_STATE');
    stock(192, 3, 0, 195);
  });

  test('F-11: the database itself refuses a second charge for one incident', async (t) => {
    const { app, itemId, id, lost } = await start(t);
    await make.dispatch(app, id, [[itemId, 10]]);
    await lost(2, { decision: 'charge' });
    assert.throws(() => app.db.exec(`INSERT INTO booking_adjustments
      (ref, booking_id, type, amount_cents, description, name_si, quantity, unit_cents, reason, loss_id, entry_date, operator, created_at)
      SELECT 'ADJ-X', booking_id, type, amount_cents, description, name_si, quantity, unit_cents, reason, loss_id, entry_date, operator, created_at
      FROM booking_adjustments`), /UNIQUE/);
  });

  test('OV-05 and I-07: an accepted shortage never lets more leave than the store holds', async (t) => {
    const app = createTestApp(t, { today: DAY });
    const itemId = await make.item(app, { openingQuantity: 50 });
    const { id } = await make.booking(app, { items: [[itemId, 60]], override: { reason: 'Hiring 10', seen: [{ itemId, shortQty: 10 }] } });
    const error = await app.refuses('rentals:recordDispatch', await make.dispatchInput(app, id, [[itemId, 60]]), 'NOT_ENOUGH_STOCK');
    assert.match(error.details.fields['lines.0.quantity'], /Only 50 are in the store/);
    await make.dispatch(app, id, [[itemId, 50]]);
    await app.refuses('rentals:recordDispatch', await make.dispatchInput(app, id, [[itemId, 1]]), 'NOT_ENOUGH_STOCK');
    assert.deepEqual(app.stock(itemId), { onHand: 0, damaged: 0, out: 50, owned: 50 });
  });

  test('L5: the trip sheet names other bookings that still need the item today', async (t) => {
    const app = createTestApp(t, { today: DAY });
    const itemId = await make.item(app, { openingQuantity: 100 });
    const first = await make.booking(app, { items: [[itemId, 60]] });
    const second = await make.booking(app, { items: [[itemId, 40]] });
    await make.booking(app, { items: [[itemId, 30]], from: '2026-12-12' });
    const line = async (id) => (await app.call('rentals:worksheet', { bookingId: id })).lines[0];
    assert.deepEqual((await line(first.id)).waitingToday.map((other) => [other.ref, other.quantity]), [[second.ref, 40]]);
    await make.dispatch(app, second.id, [[itemId, 40]]);
    assert.deepEqual((await line(first.id)).waitingToday, []);
    await make.dispatch(app, first.id, [[itemId, 60]]);
    assert.deepEqual((await line(first.id)).waitingToday, [], 'a line with nothing left to send asks nothing');
  });

  test('a trip is saved whole or not at all, once, and never ahead of time', async (t) => {
    const { app, itemId, id, stock } = await start(t);
    const chairs = await make.item(app, { openingQuantity: 5 });
    const { version } = await get(app, id);
    const booking = await get(app, id);
    await app.call('bookings:amend', {
      id, version, override: { reason: 'Hiring', seen: [{ itemId: chairs, shortQty: 5 }] },
      ...make.bookingInput({
        customerId: booking.customerId, eventDate: DAY, rentalStart: DAY, rentalEnd: DAY, rentals: [make.rental(itemId, 150), make.rental(chairs, 10)],
      }),
    });
    await app.refuses('rentals:recordDispatch', await make.dispatchInput(app, id, [[itemId, 20], [chairs, 6]]), 'NOT_ENOUGH_STOCK');
    await app.refuses('rentals:recordDispatch', await make.dispatchInput(app, id, [[itemId, 20]], { tripDate: '2026-12-11' }), 'VALIDATION');
    const input = await make.dispatchInput(app, id, [[itemId, 20]]);
    await app.refuses('rentals:recordDispatch', { ...input, lines: [...input.lines, ...input.lines] }, 'VALIDATION');
    const first = await app.call('rentals:recordDispatch', input);
    app.restart();
    assert.deepEqual(await app.call('rentals:recordDispatch', input), first);
    stock(180, 20, 0, 200);
    const back = await make.returnInput(app, id, [[itemId, 5]]);
    assert.deepEqual(await app.call('rentals:recordReturn', back), await app.call('rentals:recordReturn', back));
    stock(185, 15, 0, 200);
  });

  test('equipment leaves only for a confirmed booking', async (t) => {
    const app = createTestApp(t, { today: DAY });
    const itemId = await make.item(app);
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 5)], rentalStart: DAY, rentalEnd: DAY });
    const input = await make.dispatchInput(app, draft.id, [[itemId, 5]]);
    await app.refuses('rentals:recordDispatch', input, 'INVALID_STATE');
    await app.call('bookings:cancel', { requestId: newRequest(), id: draft.id, version: draft.version, reason: 'No longer needed' });
    await app.refuses('rentals:recordDispatch', input, 'INVALID_STATE');
  });

  test('a failure in the middle of a trip leaves nothing behind', async (t) => {
    const { app, itemId, id } = await start(t);
    const input = await make.dispatchInput(app, id, [[itemId, 20]]);
    const before = app.fingerprint();
    const { audit } = app.context;
    app.context.audit = () => { throw new Error('simulated failure'); };
    assert.equal((await app.registry.call('rentals:recordDispatch', input)).error.code, 'UNEXPECTED');
    assert.equal(app.fingerprint(), before);
    app.context.audit = audit;
    assert.equal((await app.call('rentals:recordDispatch', input)).sentQty, 20, 'the same form can be sent again');
  });
});

describe('cancelled and overdue (I-10, I-12, I-13)', () => {
  test('RL-04: cancelling keeps what is out in the collection list', async (t) => {
    const { app, itemId, id, stock } = await start(t);
    await make.dispatch(app, id, [[itemId, 100]]);
    const { version } = await get(app, id);
    await app.call('bookings:cancel', { requestId: newRequest(), id, version, reason: 'Event called off' });
    stock(100, 100, 0, 200);
    const booking = await get(app, id);
    assert.deepEqual([booking.status, booking.remainingQty, booking.outQty], ['cancelled', 0, 100]);
    assert.deepEqual((await app.call('rentals:returnBoard', { view: 'today' })).rows.map((row) => [row.bookingId, row.outQty]), [[id, 100]]);
    assert.equal((await app.call('rentals:dispatchBoard', {})).total, 0);
    app.travel('2026-12-12');
    assert.equal((await app.call('rentals:returnBoard', { view: 'overdue' })).rows[0].isOverdue, true);
    await make.collect(app, id, [[itemId, 100]]);
    assert.equal((await app.call('rentals:returnBoard', {})).total, 0);
    stock(200, 0, 0, 200);
  });

  test('RL-05: units that are late stay unavailable, and nothing is charged by a date', async (t) => {
    const { app, itemId, id } = await start(t, { quantity: 60 });
    await make.dispatch(app, id, [[itemId, 60]]);
    const next = await make.booking(app, { items: [[itemId, 180]], from: '2026-12-13' });
    assert.equal((await app.call('items:conflicts')).length, 0);
    const before = app.fingerprint();
    app.travel('2026-12-12');
    app.restart();
    const { rows: [late] } = await app.call('rentals:returnBoard', { view: 'overdue' });
    assert.deepEqual([late.bookingId, late.outQty, late.missingQty], [id, 60, 0]);
    const [conflict] = await app.call('items:conflicts');
    assert.deepEqual([conflict.shortQty, conflict.bookings.map((booking) => booking.bookingId).sort((a, b) => a - b)], [40, [id, next.id]]);
    assert.equal(app.fingerprint(), before);
  });

  test('units reported missing are not promised again after the planned return date (I-10, I-13)', async (t) => {
    const { app, itemId, id } = await start(t, { quantity: 20, to: '2026-12-12' });
    await make.dispatch(app, id, [[itemId, 20]]);
    await make.collect(app, id, [[itemId, 15]], { isFinalCollection: true });
    const free = async (date) => (await app.call('items:pick', { search: '', from: date, to: date })).find((item) => item.id === itemId).availableQty;
    assert.equal(await free('2026-12-14'), 195);
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 200)], rentalStart: '2026-12-14', rentalEnd: '2026-12-14', eventDate: '2026-12-14' });
    const error = await app.refuses('bookings:confirm', { id: draft.id, version: draft.version, override: null }, 'STOCK_SHORTAGE');
    assert.deepEqual([error.details.items[0].shortQty, error.details.items[0].holders.map((holder) => holder.bookingId)], [5, [id]]);
  });

  test('a missed deadline marks the record and changes nothing else', async (t) => {
    const { app, itemId, id, stock, losses } = await start(t);
    await make.dispatch(app, id, [[itemId, 20]]);
    await make.collect(app, id, [[itemId, 12]], { isFinalCollection: true });
    assert.equal((await losses('missing'))[0].isPastDeadline, false);
    app.travel('2027-01-20');
    const { rows: [missing] } = await app.call('rentals:losses', { view: 'missing' });
    assert.deepEqual([missing.openQty, missing.isPastDeadline], [8, true]);
    stock(192, 8, 0, 200);
    assert.equal((await app.balance(id)).outstanding, 375_000);
  });
});

describe('missing units', () => {
  test('an ordinary later collection closes the oldest missing records', async (t) => {
    const { app, itemId, id, stock, losses } = await start(t);
    await make.dispatch(app, id, [[itemId, 50]]);
    await make.collect(app, id, [[itemId, 40]], { isFinalCollection: true });
    await make.collect(app, id, [[itemId, 6]]);
    const [missing] = await losses('missing');
    assert.deepEqual([missing.foundQty, missing.openQty], [6, 4]);
    await make.collect(app, id, [], { isFinalCollection: true });
    assert.equal((await losses('missing')).length, 1, 'the same units are not marked twice');
    stock(196, 4, 0, 200);
  });

  test('found damaged, they become a damage record', async (t) => {
    const { app, itemId, id, stock, losses } = await start(t);
    await make.dispatch(app, id, [[itemId, 50]]);
    await make.collect(app, id, [[itemId, 40]], { isFinalCollection: true });
    const [missing] = await losses('missing');
    const input = { requestId: newRequest(), lossId: missing.id, goodQty: 5, damagedQty: 6, tripDate: DAY, notes: '' };
    await app.refuses('rentals:returnMissing', input, 'VALIDATION');
    await app.call('rentals:returnMissing', { ...input, requestId: newRequest(), goodQty: 4 });
    stock(194, 0, 6, 200);
    assert.deepEqual((await losses()).map((loss) => [loss.type, loss.openQty]), [['missing', 0], ['damaged', 6]]);
  });

  test('a loss without a replacement price waits until the price is set (PC-04)', async (t) => {
    const app = createTestApp(t, { today: DAY });
    const itemId = await make.item(app, { openingQuantity: 20, replacementPriceCents: null });
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    await make.dispatch(app, id, [[itemId, 10]]);
    const lineId = (await make.lineIds(app, id)).get(itemId);
    const input = { requestId: newRequest(), bookingId: id, lineId, missingId: null, quantity: 2, decision: 'charge', reason: 'Gone' };
    await app.refuses('rentals:confirmLost', input, 'PRICE_NOT_SET');
    const { lossId } = await app.call('rentals:confirmLost', { ...input, requestId: newRequest(), decision: 'later' });
    await app.refuses('rentals:chargeLoss', { requestId: newRequest(), lossId }, 'PRICE_NOT_SET');
    app.db.prepare('UPDATE items SET replacement_price_cents = 30000 WHERE id = ?').run(itemId);
    await app.call('rentals:chargeLoss', { requestId: newRequest(), lossId });
    assert.equal((await get(app, id)).adjustments[0].amountCents, 60_000);
    app.reconcile();
  });

  test('a charge can be waived with a reason, and units found before any charge close it', async (t) => {
    const { app, itemId, id, losses, lost } = await start(t);
    await make.dispatch(app, id, [[itemId, 20]]);
    const waived = await lost(2);
    await app.refuses('rentals:waiveLoss', { lossId: waived.lossId, reason: '' }, 'VALIDATION');
    await app.call('rentals:waiveLoss', { lossId: waived.lossId, reason: 'Old customer' });
    await app.refuses('rentals:waiveLoss', { lossId: waived.lossId, reason: 'Again' }, 'INVALID_STATE');
    const found = await lost(3);
    const recover = (goodQty) => app.call('rentals:recoverLoss', { requestId: newRequest(), lossId: found.lossId, goodQty, damagedQty: 0, reason: 'Found' });
    assert.equal((await recover(1)).creditCents, 0);
    assert.equal((await losses('lost'))[1].chargeStatus, 'pending');
    await recover(2);
    assert.deepEqual((await losses('lost')).map((loss) => loss.chargeStatus), ['waived', 'waived']);
    assert.deepEqual((await get(app, id)).adjustments, []);
    app.reconcile();
  });

  test('the amount shown before a charge is the amount that is posted (PC-22)', async (t) => {
    const { app, itemId, id, losses, lost } = await start(t);
    await make.dispatch(app, id, [[itemId, 20]]);
    await make.collect(app, id, [[itemId, 10]], { isFinalCollection: true });
    const [missing] = await losses('missing');
    const quote = (lossId, quantity = null) => app.call('rentals:chargeQuote', { lossId, quantity });
    const posted = async () => (await get(app, id)).adjustments.map((entry) => entry.amountCents);
    const before = app.fingerprint();
    assert.deepEqual(await quote(missing.id, 6), { quantity: 6, unitCents: 45_000, amountCents: 270_000, limited: false });
    assert.equal(app.fingerprint(), before, 'asking changes nothing');
    await lost(6, { missingId: missing.id, decision: 'charge' });
    assert.deepEqual(await posted(), [270_000]);
    const { lossId } = await lost(4, { missingId: missing.id });
    await app.call('rentals:recoverLoss', { requestId: newRequest(), lossId, goodQty: 1, damagedQty: 0, reason: 'Found' });
    assert.deepEqual(await quote(lossId), { quantity: 3, unitCents: 45_000, amountCents: 135_000, limited: false });
    await app.call('rentals:chargeLoss', { requestId: newRequest(), lossId });
    assert.deepEqual(await posted(), [270_000, 135_000]);
    await app.refuses('rentals:chargeQuote', { lossId: 999, quantity: null }, 'NOT_FOUND');
    await app.refuses('rentals:chargeQuote', { lossId, quantity: 0 }, 'VALIDATION');
  });

  test('lost units found broken stay charged, and only good ones are credited (Q14, PC-22)', async (t) => {
    const { app, itemId, id, stock, losses, lost } = await start(t);
    await make.dispatch(app, id, [[itemId, 20]]);
    const recover = (lossId, goodQty, damagedQty) => app.call('rentals:recoverLoss', { requestId: newRequest(), lossId, goodQty, damagedQty, reason: 'Found' });
    const charged = await lost(4, { decision: 'charge' });
    assert.deepEqual(await app.call('rentals:chargeQuote', { lossId: charged.lossId, quantity: 1 }), { quantity: 1, unitCents: 45_000, amountCents: 45_000, limited: false });
    assert.equal((await recover(charged.lossId, 1, 2)).creditCents, 45_000);
    stock(181, 16, 2, 199);
    const pending = await lost(3);
    assert.equal((await recover(pending.lossId, 0, 3)).creditCents, 0);
    const second = (await losses('lost')).find((loss) => loss.id === pending.lossId);
    assert.deepEqual([second.openQty, second.chargeStatus], [0, 'pending'], 'a broken unit is still owed');
    assert.deepEqual(await app.call('rentals:chargeQuote', { lossId: pending.lossId, quantity: null }), { quantity: 3, unitCents: 45_000, amountCents: 135_000, limited: false });
    await app.call('rentals:chargeLoss', { requestId: newRequest(), lossId: pending.lossId });
    assert.equal((await app.balance(id)).outstanding, 375_000 + 180_000 - 45_000 + 135_000);
    app.reconcile();
  });

  test('a charge after part was found covers only the rest', async (t) => {
    const { app, itemId, id, lost } = await start(t);
    await make.dispatch(app, id, [[itemId, 20]]);
    const { lossId } = await lost(5);
    await app.call('rentals:recoverLoss', { requestId: newRequest(), lossId, goodQty: 2, damagedQty: 0, reason: 'Found' });
    await app.call('rentals:chargeLoss', { requestId: newRequest(), lossId });
    assert.equal((await get(app, id)).adjustments[0].amountCents, 3 * 45_000);
    await app.call('rentals:recoverLoss', { requestId: newRequest(), lossId, goodQty: 3, damagedQty: 0, reason: 'Found' });
    assert.equal((await app.balance(id)).outstanding, 375_000);
    app.reconcile();
  });
});

describe('corrections (RL-06)', () => {
  const correct = async (app, id, itemId, kind, tripId, quantities, details = {}) => {
    const lineId = (await make.lineIds(app, id)).get(itemId);
    return { channel: `rentals:correct${kind}`, input: { requestId: newRequest(), tripId, reason: 'Counted again', lines: [{ lineId, ...quantities }], ...details } };
  };

  test('a wrong collection gets a linked entry, and the original stays', async (t) => {
    const { app, itemId, id, stock } = await start(t);
    await make.dispatch(app, id, [[itemId, 150]]);
    const trip = await make.collect(app, id, [[itemId, 90]]);
    stock(140, 60, 0, 200);
    const { channel, input } = await correct(app, id, itemId, 'Return', trip.tripId, { goodQty: 80, damagedQty: 0 });
    await app.refuses(channel, { ...input, reason: '' }, 'VALIDATION');
    const correction = await app.call(channel, input);
    stock(130, 70, 0, 200);
    const { trips } = await get(app, id);
    assert.deepEqual(trips.returns.map((entry) => [entry.ref, entry.lines[0].goodQty, entry.correctsRef]),
      [[trip.ref, 90, null], [correction.ref, -10, trip.ref]]);
    const again = await correct(app, id, itemId, 'Return', trip.tripId, { goodQty: 80, damagedQty: 0 });
    await app.refuses(again.channel, again.input, 'VALIDATION');
    const nested = await correct(app, id, itemId, 'Return', correction.tripId, { goodQty: 0, damagedQty: 0 });
    await app.refuses(nested.channel, nested.input, 'INVALID_STATE');
  });

  test('a correction is refused when the units have already left again', async (t) => {
    const { app, itemId, id, stock } = await start(t);
    await make.dispatch(app, id, [[itemId, 150]]);
    const trip = await make.collect(app, id, [[itemId, 90]]);
    const other = await make.booking(app, { items: [[itemId, 140]], from: '2026-12-15' });
    await make.dispatch(app, other.id, [[itemId, 135]]);
    const { channel, input } = await correct(app, id, itemId, 'Return', trip.tripId, { goodQty: 80, damagedQty: 0 });
    await app.refuses(channel, input, 'VALIDATION');
    stock(5, 195, 0, 200);
  });

  test('a wrong send-out can go down to what is still with the customer', async (t) => {
    const { app, itemId, id, stock } = await start(t);
    const trip = await make.dispatch(app, id, [[itemId, 100]]);
    await make.collect(app, id, [[itemId, 30]]);
    const low = await correct(app, id, itemId, 'Dispatch', trip.tripId, { quantity: 29 });
    await app.refuses(low.channel, low.input, 'VALIDATION');
    const high = await correct(app, id, itemId, 'Dispatch', trip.tripId, { quantity: 151 });
    await app.refuses(high.channel, high.input, 'VALIDATION');
    const right = await correct(app, id, itemId, 'Dispatch', trip.tripId, { quantity: 90 });
    await app.call(right.channel, right.input);
    stock(140, 60, 0, 200);
    assert.equal((await get(app, id)).remainingQty, 60);
  });

  test('damage entered by mistake is taken back unless it was already settled', async (t) => {
    const { app, itemId, id, stock, losses } = await start(t);
    await make.dispatch(app, id, [[itemId, 100]]);
    const trip = await make.collect(app, id, [[itemId, 40, 10]]);
    const fix = await correct(app, id, itemId, 'Return', trip.tripId, { goodQty: 46, damagedQty: 4 });
    await app.call(fix.channel, fix.input);
    stock(146, 50, 4, 200);
    const [damage, ...others] = await losses('damaged');
    assert.deepEqual([damage.quantity, others.length], [4, 0]);
    await app.call('rentals:chargeLoss', { requestId: newRequest(), lossId: damage.id });
    const late = await correct(app, id, itemId, 'Return', trip.tripId, { goodQty: 50, damagedQty: 0 });
    await app.refuses(late.channel, late.input, 'VALIDATION');
  });

  test('on the last collection, units that did not come back after all are missing', async (t) => {
    const { app, itemId, id, stock, losses } = await start(t);
    await make.dispatch(app, id, [[itemId, 100]]);
    const trip = await make.collect(app, id, [[itemId, 100]], { isFinalCollection: true });
    const fix = await correct(app, id, itemId, 'Return', trip.tripId, { goodQty: 95, damagedQty: 0 });
    await app.call(fix.channel, fix.input);
    assert.deepEqual((await losses('missing')).map((loss) => loss.openQty), [5]);
    stock(195, 5, 0, 200);
  });
});

describe('damaged units (I-09)', () => {
  test('cannot be promised until repaired, from the incident or from the item page', async (t) => {
    const { app, itemId, id, stock, losses } = await start(t);
    await make.dispatch(app, id, [[itemId, 100]]);
    await make.collect(app, id, [[itemId, 90, 10]]);
    const free = async () => (await app.call('items:pick', { search: '', from: '2026-12-20', to: '2026-12-20' }))[0].availableQty;
    assert.equal(await free(), 190);
    await app.call('items:adjustStock', { requestId: newRequest(), itemId, type: 'repair', quantity: 4, reason: 'Mended' });
    assert.equal(await free(), 194);
    const [damage] = await losses('damaged');
    assert.deepEqual([damage.repairedQty, damage.openQty], [4, 6]);
    const resolve = (quantity) => ({ requestId: newRequest(), lossId: damage.id, action: 'write_off', quantity, reason: 'Broken' });
    await app.refuses('rentals:resolveDamage', resolve(7), 'VALIDATION');
    await app.call('rentals:resolveDamage', resolve(6));
    stock(144 + 50, 0, 0, 194);
  });

  test('the lists sort incidents by what staff must do next', async (t) => {
    const { app, itemId, id, lost } = await start(t);
    await make.dispatch(app, id, [[itemId, 100]]);
    await make.collect(app, id, [[itemId, 80, 5]], { isFinalCollection: true });
    await lost(3, { decision: 'charge' });
    const counts = async () => (await app.call('rentals:counts')).losses;
    assert.deepEqual(await counts(), { missing: 1, open: 1, settled: 1 });
    for (const [view, types] of [['missing', ['missing']], ['open', ['damaged']], ['settled', ['lost']]]) {
      assert.deepEqual((await app.call('rentals:losses', { view })).rows.map((row) => row.type), types);
    }
  });
});
