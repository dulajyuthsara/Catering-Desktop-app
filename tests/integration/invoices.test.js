import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const TODAY = '2026-12-10';

async function start(t, options = {}) {
  const app = createTestApp(t, { today: TODAY, ...options });
  const itemId = await make.item(app, { openingQuantity: 500, rentalPriceCents: 2_500, replacementPriceCents: 45_000, nameEn: 'Round plate', nameSi: 'පිඟාන' });
  return { app, itemId };
}

const preview = (app, bookingId, details = {}) => app.call('invoices:preview', { bookingId, ...details });
const issueInput = async (app, bookingId) => ({ requestId: newRequest(), bookingId, fingerprint: (await preview(app, bookingId)).fingerprint });
const issue = async (app, bookingId) => app.call('invoices:issue', await issueInput(app, bookingId));
const get = (app, id) => app.call('invoices:get', { id });

async function reviseInput(app, invoice, reason = 'Wrong quantity') {
  const { fingerprint } = await preview(app, invoice.bookingId, { replacesId: invoice.id });
  return { requestId: newRequest(), invoiceId: invoice.id, fingerprint, reason };
}

async function amendQuantity(app, id, itemId, quantity) {
  const booking = await app.call('bookings:get', { id });
  await app.call('bookings:amend', {
    id, version: booking.version, override: null,
    ...make.bookingInput({
      customerId: booking.customerId, eventDate: booking.eventDate, rentalStart: booking.rentalStart, rentalEnd: booking.rentalEnd,
      rentals: [make.rental(itemId, quantity)],
    }),
  });
}

async function loseUnits(app, id, itemId, quantity) {
  return app.call('rentals:confirmLost', {
    requestId: newRequest(), bookingId: id, lineId: (await make.lineIds(app, id)).get(itemId), missingId: null, quantity,
    decision: 'charge', reason: 'Not found',
  });
}

describe('numbers (F-03)', () => {
  test('IN-01, IN-02 and IN-05: one number each, never used again', async (t) => {
    const { app, itemId } = await start(t);
    const bookings = [];
    for (let index = 0; index < 4; index += 1) bookings.push((await make.booking(app, { items: [[itemId, 10]] })).id);
    const numbers = [];
    for (const id of bookings.slice(0, 3)) {
      const input = await issueInput(app, id);
      const first = await app.call('invoices:issue', input);
      assert.deepEqual(await app.call('invoices:issue', input), first);
      numbers.push(first);
    }
    assert.deepEqual(numbers.map((invoice) => invoice.number), ['INV-0001', 'INV-0002', 'INV-0003']);
    await app.refuses('invoices:void', { invoiceId: numbers[1].id, reason: '' }, 'VALIDATION');
    await app.call('invoices:void', { invoiceId: numbers[1].id, reason: 'Wrong customer' });
    await app.refuses('invoices:void', { invoiceId: numbers[1].id, reason: 'Again' }, 'INVALID_STATE');
    app.restart();
    assert.equal((await issue(app, bookings[3])).number, 'INV-0004');
    const { rows, totals } = await app.call('invoices:list', {});
    assert.deepEqual(rows.map((row) => [row.number, row.isVoid]),
      [['INV-0004', false], ['INV-0003', false], ['INV-0002', true], ['INV-0001', false]]);
    assert.equal(totals.invoicedCents, 75_000, 'a void invoice does not count');
    app.reconcile();
  });

  test('IN-03: a failed issue leaves no gap', async (t) => {
    const { app, itemId } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const input = await issueInput(app, id);
    const before = app.fingerprint();
    const { audit } = app.context;
    app.context.audit = () => { throw new Error('simulated failure'); };
    assert.equal((await app.registry.call('invoices:issue', input)).error.code, 'UNEXPECTED');
    assert.equal(app.fingerprint(), before);
    app.context.audit = audit;
    assert.equal((await app.call('invoices:issue', input)).number, 'INV-0001');
  });

  test('IN-06: INV-10000 follows INV-9999 and sorts after it', async (t) => {
    const { app, itemId } = await start(t);
    app.db.prepare("UPDATE number_sequences SET last_value = 9998 WHERE name = 'invoice'").run();
    for (const number of ['INV-9999', 'INV-10000']) {
      const { id } = await make.booking(app, { items: [[itemId, 10]] });
      assert.equal((await issue(app, id)).number, number);
    }
    const { rows } = await app.call('invoices:list', { sort: 'number', direction: 'asc' });
    assert.deepEqual(rows.map((row) => row.number), ['INV-9999', 'INV-10000']);
  });

  test('IN-08 and F-04: the database refuses a repeated number and any change', async (t) => {
    const { app, itemId } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    await issue(app, id);
    const columns = app.db.prepare('SELECT name FROM pragma_table_info(?)').all('invoices').map((row) => row.name).filter((name) => name !== 'id');
    assert.throws(() => app.db.exec(`INSERT INTO invoices (${columns}) SELECT ${columns} FROM invoices`), /UNIQUE/);
    assert.throws(() => app.db.prepare('UPDATE invoices SET total_cents = 1').run(), /permanent/);
    assert.throws(() => app.db.prepare('DELETE FROM invoices').run(), /permanent/);
    assert.throws(() => app.db.prepare('DELETE FROM invoice_lines').run(), /permanent/);
  });
});

describe('what is printed', () => {
  test('a preview takes no number and changes nothing', async (t) => {
    const { app, itemId } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const before = app.fingerprint();
    const { snapshot } = await preview(app, id);
    assert.equal(snapshot.number, undefined);
    assert.equal(app.fingerprint(), before);
  });

  test('IN-09: later changes never reach an issued invoice', async (t) => {
    const { app, itemId } = await start(t);
    const customerId = await make.customer(app, { name: 'Original Name', address: '1 Old Street' });
    const { id } = await make.booking(app, { customerId, items: [[itemId, 10]] });
    const invoice = await issue(app, id);
    const before = await get(app, invoice.id);
    app.db.prepare("UPDATE items SET rental_price_cents = 9900, name_en = 'Other'").run();
    const customer = await app.call('customers:get', { id: customerId });
    await app.call('customers:update', {
      id: customerId, version: customer.version, name: 'New Name', phone: customer.phone, phoneAlt: '', address: '2 New Street', email: '', notes: '',
    });
    await make.pay(app, id, 25_000);
    app.restart();
    const after = await get(app, invoice.id);
    assert.deepEqual(after.snapshot, before.snapshot);
    assert.equal(after.isIntact, true);
    assert.deepEqual([after.snapshot.customer.name, after.snapshot.lines[0].descriptionSi, after.snapshot.balanceCents], ['Original Name', 'පිඟාන', 25_000]);
    assert.equal(after.outstandingCents, 0, 'the current balance is shown beside the document');
  });

  test('F-13: cost, margin, internal notes and shortages are never copied', async (t) => {
    const { app, itemId } = await start(t);
    const food = await make.menuItem(app, { sellingPriceCents: 65_000, costCents: 41_357 });
    const { id } = await make.booking(app, {
      items: [[itemId, 510]], menus: [make.plate([food], 10)], instructions: 'SECRET-A', cateringInstructions: 'SECRET-B',
      override: { reason: 'SECRET-C', seen: [{ itemId, shortQty: 10 }] },
    });
    const { snapshot } = await preview(app, id);
    const text = JSON.stringify(snapshot);
    assert.doesNotMatch(text, /SECRET|41357|413570|cost|margin|profit|markup/i);
    assert.deepEqual(snapshot.lines.map((line) => line.section), ['catering', 'rental']);
  });

  test('the lines add up to the total, with a discount (PC-27) and credits last', async (t) => {
    const { app, itemId } = await start(t);
    const { id } = await make.booking(app, {
      items: [[itemId, 100]], transportChargeCents: 350_000, extras: [{ description: 'Setup', amountCents: 20_000 }],
      discountCents: 10_000, discountReason: 'Regular customer',
    });
    make.olderPriceCredit(app, id, 5_000, 'Late');
    const invoice = await get(app, (await issue(app, id)).id);
    assert.deepEqual(invoice.snapshot.lines.map((line) => [line.section, line.amountCents]),
      [['rental', 250_000], ['transport', 350_000], ['extra', 20_000], ['discount', -10_000], ['credit', -5_000]]);
    assert.deepEqual([invoice.totalCents, invoice.outstandingCents, invoice.invoiceStatus], [605_000, 605_000, 'issued']);
    app.reconcile();
  });
});

describe('refusals', () => {
  test('a draft, a second invoice and an outdated preview are refused', async (t) => {
    const { app, itemId } = await start(t);
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 5)] });
    await app.refuses('invoices:preview', { bookingId: draft.id }, 'INVALID_STATE');
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const old = await issueInput(app, id);
    await make.pay(app, id, 5_000);
    await app.refuses('invoices:issue', old, 'PREVIEW_OUTDATED');
    await issue(app, id);
    await app.refuses('invoices:issue', await issueInput(app, id), 'INVALID_STATE');
  });

  test('PC-11: an invoice needs the real business details', async (t) => {
    const app = createTestApp(t, { today: TODAY, setUp: false });
    app.services.settings.completeSetup({
      business: { name: 'Test Catering', address: '', phone: '', terms: '' }, operators: [{ name: 'Nimal' }], preferences: {}, backup: {},
    });
    app.services.operators.select({ operatorId: 1 });
    const { id } = await make.booking(app, { items: [[await make.item(app), 10]] });
    assert.deepEqual((await preview(app, id)).missingDetails, ['address', 'phone number', 'invoice terms']);
    const { message } = await app.refuses('invoices:issue', await issueInput(app, id), 'BUSINESS_DETAILS_MISSING');
    assert.equal(message, 'The invoice was not issued. Add the address, phone number and invoice terms in Settings first.');
    const business = { name: 'Test Catering', address: '1 Sample Road', phone: '011 000 0000', terms: '' };
    await app.call('settings:updateBusiness', business);
    await app.refuses('invoices:issue', await issueInput(app, id), 'BUSINESS_DETAILS_MISSING');
    await app.call('settings:updateBusiness', { ...business, terms: 'Sample terms.' });
    await issue(app, id);
  });
});

describe('corrections (PC-24, ADR 0007)', () => {
  test('a revision voids the old invoice and issues the new one together', async (t) => {
    const { app, itemId } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const first = await issue(app, id);
    await amendQuantity(app, id, itemId, 12);
    assert.equal((await get(app, first.id)).invoiceStatus, 'outdated');
    assert.equal((await app.call('invoices:counts')).outdated, 1);
    const input = await reviseInput(app, first);
    await app.refuses('invoices:revise', { ...input, fingerprint: '0'.repeat(64) }, 'PREVIEW_OUTDATED');
    const second = await app.call('invoices:revise', input);
    assert.deepEqual(await app.call('invoices:revise', input), second);
    const [old, now] = [await get(app, first.id), await get(app, second.id)];
    assert.deepEqual([old.isVoid, old.totalCents, old.replacedByNumber], [true, 25_000, 'INV-0002']);
    assert.deepEqual([now.totalCents, now.snapshot.related.number, now.invoiceStatus], [30_000, 'INV-0001', 'issued']);
    assert.equal((await app.balance(id)).outstanding, 30_000, 'invoices never change what is owed');
    app.reconcile();
  });

  test('a later charge gets its own invoice, and only that charge is on it', async (t) => {
    const { app, itemId } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const first = await issue(app, id);
    const supplement = async () => {
      const { fingerprint } = await preview(app, id, { supplementsId: first.id });
      return { requestId: newRequest(), invoiceId: first.id, fingerprint };
    };
    await app.refuses('invoices:preview', { bookingId: id, supplementsId: first.id }, 'INVALID_STATE');
    await make.dispatch(app, id, [[itemId, 10]]);
    await loseUnits(app, id, itemId, 2);
    assert.equal((await get(app, first.id)).invoiceStatus, 'outdated');
    assert.equal((await get(app, first.id)).newCharges.length, 1);
    const second = await app.call('invoices:supplement', await supplement());
    const extra = await get(app, second.id);
    assert.deepEqual([extra.number, extra.kind, extra.totalCents, extra.snapshot.lines.map((line) => line.section)],
      ['INV-0002', 'supplementary', 90_000, ['replacement']]);
    assert.equal(extra.invoiceStatus, 'issued');
    await app.refuses('invoices:void', { invoiceId: first.id, reason: 'Wrong' }, 'INVALID_STATE');

    const third = await app.call('invoices:revise', await reviseInput(app, first));
    const { rows } = await app.call('invoices:list', { view: 'issued' });
    assert.deepEqual(rows.map((row) => [row.id, row.totalCents]), [[third.id, 115_000]]);
    app.reconcile();
  });

  test('a supplementary invoice is refused when the booking itself changed', async (t) => {
    const { app, itemId } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const first = await issue(app, id);
    await make.dispatch(app, id, [[itemId, 10]]);
    await loseUnits(app, id, itemId, 2);
    await amendQuantity(app, id, itemId, 20);
    const { fingerprint } = await preview(app, id, { supplementsId: first.id });
    await app.refuses('invoices:supplement', { requestId: newRequest(), invoiceId: first.id, fingerprint }, 'INVALID_STATE');
  });

  test('a cancelled booking is billed only for what is still owed', async (t) => {
    const { app } = await start(t);
    const { id } = await make.booking(app, { menus: [make.plate([await make.menuItem(app)], 20)] });
    const first = await issue(app, id);
    let { version } = await app.call('bookings:get', { id });
    ({ version } = await app.call('bookings:setPreparation', { id, version, stage: 'cooking_started' }));
    await app.call('bookings:cancel', { requestId: newRequest(), id, version, reason: 'Called off', chargeCents: 100_000 });
    const revised = await get(app, (await app.call('invoices:revise', await reviseInput(app, first, 'Cancelled'))).id);
    assert.deepEqual(revised.snapshot.lines.map((line) => [line.section, line.amountCents]), [['cancellation', 100_000]]);
    assert.equal(revised.snapshot.booking.isCancelled, true);
    app.reconcile();
  });
});

test('F-09: issuing, revising and voiding never create income', async (t) => {
  const { app, itemId } = await start(t);
  const { id } = await make.booking(app, { items: [[itemId, 10]] });
  const first = await issue(app, id);
  await amendQuantity(app, id, itemId, 12);
  const second = await app.call('invoices:revise', await reviseInput(app, first));
  await app.call('invoices:void', { invoiceId: second.id, reason: 'Not needed' });
  assert.deepEqual((await app.call('payments:list', {})).totals, { receivedCents: 0, refundedCents: 0, netCents: 0 });
  assert.deepEqual(await app.balance(id), { outstanding: 30_000, received: 0, credits: 0, status: 'unpaid' });
  assert.equal((await app.call('invoices:counts')).ready, 1);
});
