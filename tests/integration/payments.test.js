import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const TODAY = '2026-12-01';

/** One confirmed booking with this total. */
async function start(t, totalCents) {
  const app = createTestApp(t, { today: TODAY });
  const itemId = await make.item(app, { rentalPriceCents: totalCents });
  const { id } = await make.booking(app, { items: [[itemId, 1]] });
  const balance = async (received, credits, outstanding, status) => {
    assert.deepEqual(await app.balance(id), { received, credits, outstanding, status });
    app.reconcile();
  };
  return { app, id, itemId, balance };
}

const refund = (bookingId, amountCents, details = {}) => ({
  requestId: newRequest(), bookingId, amountCents, entryDate: TODAY, method: 'cash', reference: '', notes: '',
  reason: 'Agreed with the customer', ...details,
});
const reverse = (paymentId, details = {}) => ({ requestId: newRequest(), paymentId, reason: 'Typing mistake', ...details });

describe('the balance (F-08)', () => {
  test('FN-01: advance, two instalments and a refund, which never lowers the price (PC-27)', async (t) => {
    const app = createTestApp(t, { today: TODAY });
    const itemId = await make.item(app, { rentalPriceCents: 25_000 });
    const food = await make.menuItem(app, { sellingPriceCents: 65_000 });
    {
      const { id } = await make.booking(app, {
        items: [[itemId, 100]], menus: [make.plate([food], 120)], transportChargeCents: 350_000, from: '2026-12-20',
      });
      const steps = [[0, 10_650_000, 'unpaid'], [2_000_000, 8_650_000, 'part_paid'], [5_000_000, 3_650_000, 'part_paid'], [3_650_000, 0, 'paid']];
      for (const [amount, outstanding, status] of steps) {
        if (amount > 0) await make.pay(app, id, amount);
        const balance = await app.balance(id);
        assert.deepEqual([balance.outstanding, balance.status], [outstanding, status]);
      }
      await app.refuses('payments:refund', refund(id, 500_000, { alsoReducePrice: true }), 'VALIDATION');
      await app.call('payments:refund', refund(id, 500_000));
      assert.deepEqual(await app.balance(id), { received: 10_150_000, credits: 0, outstanding: 500_000, status: 'part_paid' });
      const { totals } = await app.call('payments:list', { bookingId: id });
      assert.deepEqual(totals, { receivedCents: 10_650_000, refundedCents: 500_000, netCents: 10_150_000 });
    }
    app.reconcile();
  });

  test('FN-03: a returned cheque and a typing mistake are reversed, not refunded', async (t) => {
    const { app, id, balance } = await start(t, 5_000_000);
    await app.refuses('payments:record', make.payment(app, id, 1_500_000, { method: 'cheque' }), 'VALIDATION');
    const cheque = await make.pay(app, id, 1_500_000, { method: 'cheque', chequeNumber: '004512', chequeBank: 'Sample Bank' });
    await balance(1_500_000, 0, 3_500_000, 'part_paid');
    app.travel('2027-01-05');
    const input = reverse(cheque.id, { reason: 'Returned by the bank' });
    const first = await app.call('payments:reverse', input);
    assert.deepEqual(await app.call('payments:reverse', input), first);
    await balance(0, 0, 5_000_000, 'unpaid');
    await app.refuses('payments:reverse', reverse(cheque.id), 'INVALID_STATE');
    await app.refuses('payments:reverse', reverse(first.id), 'INVALID_STATE');

    const { payments } = await app.call('bookings:get', { id });
    assert.deepEqual(payments.map((entry) => [entry.type, entry.amountCents, entry.entryDate, entry.reversedByRef ?? entry.reversesRef]),
      [['payment', 1_500_000, TODAY, first.ref], ['payment_reversal', 1_500_000, '2027-01-05', cheque.ref]]);
    const december = await app.call('payments:list', { from: '2026-12-01', to: '2026-12-31' });
    assert.equal(december.totals.netCents, 1_500_000, 'the earlier month stays as it was reported');
    assert.equal((await app.call('payments:list', { type: 'refunds' })).total, 0);

    const typo = await make.pay(app, id, 500_000);
    await app.call('payments:reverse', reverse(typo.id));
    await make.pay(app, id, 5_000_000);
    await balance(5_000_000, 0, 0, 'paid');
  });

  test('FN-04: a loss after full payment is owed, and units found later become credit', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const itemId = await make.item(app, { rentalPriceCents: 40_000, replacementPriceCents: 45_000 });
    for (const paidFirst of [false, true]) {
      const { id } = await make.booking(app, { items: [[itemId, 100]] });
      await make.pay(app, id, 4_000_000);
      await make.dispatch(app, id, [[itemId, 100]]);
      await make.collect(app, id, [[itemId, 95]]);
      const { lossId } = await app.call('rentals:confirmLost', {
        requestId: newRequest(), bookingId: id, lineId: (await make.lineIds(app, id)).get(itemId), missingId: null, quantity: 5,
        decision: 'charge', reason: 'Not found',
      });
      assert.equal((await app.balance(id)).outstanding, 225_000);
      if (paidFirst) await make.pay(app, id, 225_000);
      await app.call('rentals:recoverLoss', { requestId: newRequest(), lossId, goodQty: 2, damagedQty: 0, reason: 'Found' });
      const { outstanding, status } = await app.balance(id);
      assert.deepEqual([outstanding, status], paidFirst ? [-90_000, 'in_credit'] : [135_000, 'part_paid']);
    }
    app.reconcile();
  });

  test('every balance equals a direct sum over its entries, price reductions recorded before PC-27 included', async (t) => {
    const { app, id } = await start(t, 1_000_000);
    const payment = await make.pay(app, id, 600_000);
    await app.call('payments:refund', refund(id, 100_000));
    // Before the client's answer of 2026-12-11 a price could be reduced. Such an entry still counts.
    make.olderPriceCredit(app, id, 150_000, 'Late delivery');
    await app.call('payments:reverse', reverse(payment.id));
    const { adjustments, payments, contractTotalCents, outstandingCents } = await app.call('bookings:get', { id });
    const sign = { payment: 1, payment_reversal: -1, refund: -1, refund_reversal: 1 };
    const received = payments.reduce((sum, entry) => sum + sign[entry.type] * entry.amountCents, 0);
    const credits = adjustments.reduce((sum, entry) => sum + entry.amountCents, 0);
    assert.equal(outstandingCents, contractTotalCents - credits - received);
    assert.equal(outstandingCents, 1_000_000 - 150_000 + 100_000);
  });
});

describe('taking back part of a charge (H2)', () => {
  test('a wrong charge is reduced after confirming in any state, never below nothing, and recoveries credit only what is left', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const itemId = await make.item(app, { rentalPriceCents: 10_000, replacementPriceCents: 45_000 });
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    await make.dispatch(app, id, [[itemId, 10]]);
    await make.collect(app, id, [[itemId, 8]]);
    const { lossId } = await app.call('rentals:confirmLost', {
      requestId: newRequest(), bookingId: id, lineId: (await make.lineIds(app, id)).get(itemId), missingId: null, quantity: 2,
      decision: 'charge', reason: 'Not found',
    });
    const [charge] = (await app.call('bookings:get', { id })).adjustments;
    const reduce = (amountCents, details = {}) => ({ requestId: newRequest(), adjustmentId: charge.id, amountCents, reason: 'Wrong price typed', ...details });

    const untouched = app.fingerprint();
    await app.refuses('payments:creditCharge', reduce(90_001), 'VALIDATION');
    await app.refuses('payments:creditCharge', reduce(1_000, { reason: '' }), 'VALIDATION');
    assert.equal(app.fingerprint(), untouched, 'a refused reduction changes nothing');
    await app.call('payments:creditCharge', reduce(30_000));
    const after = await app.call('bookings:get', { id });
    assert.deepEqual(after.adjustments.map((entry) => [entry.type, entry.amountCents, entry.openCents ?? null]),
      [['replacement_charge', 90_000, 60_000], ['charge_credit', 30_000, null]]);
    assert.equal(after.adjustments[1].creditsRef, charge.ref);

    await app.call('bookings:cancel', { requestId: newRequest(), id, version: after.version, reason: 'Called off' });
    assert.equal((await app.balance(id)).outstanding, 60_000, 'the charge and its reduction outlive the price');
    await app.call('payments:creditCharge', reduce(10_000));
    const { creditCents } = await app.call('rentals:recoverLoss', { requestId: newRequest(), lossId, goodQty: 2, damagedQty: 0, reason: 'Found' });
    assert.equal(creditCents, 50_000);
    assert.equal((await app.balance(id)).outstanding, 0);
    await app.refuses('payments:creditCharge', reduce(1), 'VALIDATION');

    const insert = (creditsId) => app.db.prepare(`INSERT INTO booking_adjustments
      (ref, booking_id, type, amount_cents, description, quantity, unit_cents, reason, loss_id, credits_id, entry_date, operator, created_at)
      VALUES ('ADJ-X', ?, 'charge_credit', 1, 'x', 1, 1, 'x', ?, ?, '2026-12-10', 'Nimal', '2026-12-10T04:30:00.000Z')`).run(id, charge.lossId, creditsId);
    assert.throws(() => insert(charge.id), /larger than the charge/);
    const credits = (await app.call('bookings:get', { id })).adjustments.filter((entry) => entry.type !== 'replacement_charge');
    assert.throws(() => insert(credits[0].id), /part of a charge/);
    app.reconcile();
  });

  test('a completed booking\'s charge can be reduced, and the price credit stays within the price', async (t) => {
    const { app, id, itemId } = await start(t, 1_000_000);
    await make.dispatch(app, id, [[itemId, 1]]);
    await app.call('rentals:confirmLost', {
      requestId: newRequest(), bookingId: id, lineId: (await make.lineIds(app, id)).get(itemId), missingId: null, quantity: 1,
      decision: 'charge', reason: 'Not found',
    });
    const booking = await app.call('bookings:get', { id });
    await app.call('bookings:complete', { id, version: booking.version });
    await app.call('payments:creditCharge', { requestId: newRequest(), adjustmentId: booking.adjustments[0].id, amountCents: 45_000, reason: 'Goodwill' });
    assert.equal((await app.balance(id)).outstanding, 1_000_000);
  });
});

describe('recording money', () => {
  test('Q22: only cash, bank transfer and cheque are accepted', async (t) => {
    const { app, id } = await start(t, 1_000_000);
    for (const method of ['card', 'deposit', '']) {
      await app.refuses('payments:record', { ...make.payment(app, id, 10_000), method }, 'VALIDATION');
    }
    const cheque = { chequeNumber: '000123', chequeBank: 'Sample Bank' };
    for (const method of ['cash', 'bank_transfer', 'cheque']) {
      await app.call('payments:record', { ...make.payment(app, id, 10_000), method, ...(method === 'cheque' ? cheque : {}) });
    }
    assert.equal((await app.balance(id)).received, 30_000);
    assert.throws(() => app.db.prepare(`INSERT INTO payments (ref, booking_id, type, amount_cents, entry_date, method, reference, notes, operator, created_at)
      VALUES ('X-1', ?, 'payment', 100, '2026-12-01', 'card', '', '', 'Nimal', '2026-12-01T00:00:00Z')`).run(id), /CHECK constraint failed/);
  });

  test('Q20: there is no security deposit anywhere', async (t) => {
    const { app, id } = await start(t, 1_000_000);
    assert.deepEqual(app.registry.channels().filter((channel) => /deposit/i.test(channel)), []);
    assert.throws(() => app.db.prepare(`INSERT INTO payments (ref, booking_id, type, amount_cents, entry_date, method, reference, notes, operator, created_at)
      VALUES ('X-2', ?, 'deposit', 100, '2026-12-01', 'cash', '', '', 'Nimal', '2026-12-01T00:00:00Z')`).run(id), /CHECK constraint failed/);
  });

  test('a double click and a restart record it once', async (t) => {
    const { app, id, balance } = await start(t, 1_000_000);
    const input = make.payment(app, id, 400_000);
    const first = await app.call('payments:record', input);
    app.restart();
    assert.deepEqual(await app.call('payments:record', input), first);
    await app.refuses('payments:record', { ...input, amountCents: 500_000 }, 'REQUEST_REUSED');
    await balance(400_000, 0, 600_000, 'part_paid');
  });

  test('paying too much needs a decision', async (t) => {
    const { app, id, balance } = await start(t, 1_000_000);
    const error = await app.refuses('payments:record', make.payment(app, id, 1_200_000), 'OVERPAYMENT');
    assert.equal(error.details.extraCents, 200_000);
    await make.pay(app, id, 1_200_000, { keepExtra: true });
    await balance(1_200_000, 0, -200_000, 'in_credit');
  });

  test('future dates, drafts and cancelled bookings without a charge are refused', async (t) => {
    const { app, id, itemId } = await start(t, 1_000_000);
    await app.refuses('payments:record', make.payment(app, id, 1_000, { entryDate: '2026-12-02' }), 'VALIDATION');
    await app.refuses('payments:record', make.payment(app, id, 0), 'VALIDATION');
    await app.refuses('payments:record', make.payment(app, id, 10.5), 'VALIDATION');
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 1)] });
    await app.refuses('payments:record', make.payment(app, draft.id, 1_000), 'INVALID_STATE');
    const { version } = await app.call('bookings:get', { id });
    await app.call('bookings:cancel', { requestId: newRequest(), id, version, reason: 'Called off' });
    await app.refuses('payments:record', make.payment(app, id, 1_000), 'INVALID_STATE');
  });

  test('a cancelled booking that owes money after a returned cheque can be paid (M1)', async (t) => {
    const { app, id } = await start(t, 1_000_000);
    const payment = await make.pay(app, id, 300_000);
    const { version } = await app.call('bookings:get', { id });
    await app.call('bookings:cancel', { requestId: newRequest(), id, version, reason: 'Called off' });
    await app.call('payments:refund', refund(id, 300_000));
    await app.call('payments:reverse', reverse(payment.id, { reason: 'Cheque returned' }));
    assert.equal((await app.balance(id)).outstanding, 300_000);
    assert.equal((await app.call('bookings:get', { id })).actions.recordPayment, true);
    await make.pay(app, id, 300_000);
    assert.equal((await app.balance(id)).outstanding, 0);
  });

  test('a cancelled booking whose charges were all taken back takes no payment (P8-R2 L-1)', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const itemId = await make.item(app, { rentalPriceCents: 10_000, replacementPriceCents: 45_000 });
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    await make.dispatch(app, id, [[itemId, 10]]);
    await make.collect(app, id, [[itemId, 8]]);
    await app.call('rentals:confirmLost', {
      requestId: newRequest(), bookingId: id, lineId: (await make.lineIds(app, id)).get(itemId), missingId: null, quantity: 2,
      decision: 'charge', reason: 'Not found',
    });
    const [charge] = (await app.call('bookings:get', { id })).adjustments;
    await app.call('payments:creditCharge', { requestId: newRequest(), adjustmentId: charge.id, amountCents: 90_000, reason: 'Ours after all' });
    const { version } = await app.call('bookings:get', { id });
    await app.call('bookings:cancel', { requestId: newRequest(), id, version, reason: 'Called off' });
    assert.equal((await app.balance(id)).outstanding, 0);
    assert.equal((await app.call('bookings:get', { id })).actions.recordPayment, false);
    await app.refuses('payments:record', make.payment(app, id, 5_000), 'INVALID_STATE');
  });

  test('a refund never exceeds what is held, and there is no price reduction (PC-27)', async (t) => {
    const { app, id } = await start(t, 1_000_000);
    await app.refuses('payments:refund', refund(id, 1), 'INVALID_STATE');
    await make.pay(app, id, 300_000);
    await app.refuses('payments:refund', refund(id, 300_001), 'VALIDATION');
    await assert.rejects(() => app.call('payments:credit', { requestId: newRequest(), bookingId: id, amountCents: 1, reason: 'Agreed' }));
    assert.equal((await app.call('bookings:get', { id })).actions.credit, undefined);
  });

  test('a wrong refund is reversed too', async (t) => {
    const { app, id, balance } = await start(t, 1_000_000);
    await make.pay(app, id, 1_000_000);
    const wrong = await app.call('payments:refund', refund(id, 250_000));
    await app.call('payments:reverse', reverse(wrong.id));
    await balance(1_000_000, 0, 0, 'paid');
    const { totals } = await app.call('payments:list', {});
    assert.deepEqual(totals, { receivedCents: 1_000_000, refundedCents: 0, netCents: 1_000_000 });
  });

  test('F-06: the database refuses to change or delete posted entries', async (t) => {
    const { app, id } = await start(t, 1_000_000);
    await make.pay(app, id, 300_000);
    make.olderPriceCredit(app, id, 1_000);
    for (const table of ['payments', 'booking_adjustments', 'activity_logs']) {
      assert.throws(() => app.db.prepare(`DELETE FROM ${table}`).run(), /permanent/, table);
    }
    assert.throws(() => app.db.prepare('UPDATE payments SET amount_cents = 1').run(), /permanent/);
    assert.throws(() => app.db.prepare('UPDATE booking_adjustments SET amount_cents = 1').run(), /permanent/);
  });

  test('a failed audit entry keeps the payment out as well (S-03)', async (t) => {
    const { app, id } = await start(t, 1_000_000);
    const before = app.fingerprint();
    app.context.audit = () => { throw new Error('simulated failure'); };
    const result = await app.registry.call('payments:record', make.payment(app, id, 1_000));
    assert.equal(result.error.code, 'UNEXPECTED');
    assert.equal(app.fingerprint(), before);
  });

  test('cheque and reference numbers stay out of the activity log and can be searched', async (t) => {
    const { app, id } = await start(t, 1_000_000);
    await make.pay(app, id, 1_000, { method: 'cheque', chequeNumber: '778899', chequeBank: 'Sample Bank' });
    assert.doesNotMatch(JSON.stringify(app.db.prepare('SELECT * FROM activity_logs').all()), /778899|Sample Bank/);
    assert.equal((await app.call('payments:list', { search: '7788' })).total, 1);
    assert.equal((await app.call('payments:list', { method: 'cash' })).total, 0);
  });
});
