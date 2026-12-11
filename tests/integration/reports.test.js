import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const Workbook = createRequire(import.meta.url)('exceljs/lib/doc/workbook.js');
const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' };
const DECEMBER = { from: '2026-12-01', to: '2026-12-31' };

/**
 * Two months worked out by hand, in cents:
 *
 * November  received 1,000,000 cash + 500,000 transfer + 300,000 cheque = 1,800,000
 *           expenses   200,000 cash + 400,000 transfer                  =   600,000   net  1,200,000
 * December  received   250,000 cash - 300,000 returned cheque           =   -50,000
 *           refunded    50,000 cash
 *           expenses   120,000 - 120,000 + 100,000 cash                 =   100,000   net   -200,000
 * Cash box  November 0 -> 800,000, December 800,000 -> 900,000
 */
async function twoMonths(t) {
  const app = createTestApp(t, { today: '2026-11-05' });
  const categories = new Map((await app.call('expenseCategories:list')).map((row) => [row.name, row.id]));
  const spend = (name, amountCents, method = 'cash', description = 'Market') => app.call('expenses:record', {
    requestId: newRequest(), categoryId: categories.get(name), description, amountCents, entryDate: app.context.today(), method, reference: '', notes: '',
  });
  const plates = await make.item(app, { nameEn: 'Dinner plate', nameSi: 'පිඟාන', openingQuantity: 100 });
  const rice = await make.menuItem(app, { sellingPriceCents: 25_000, costCents: 15_000 });
  const salad = await make.menuItem(app, { sellingPriceCents: 10_000, costCents: null });
  const perera = await make.customer(app, { name: 'Perera' });
  const silva = await make.customer(app, { name: '=Silva' });

  const first = await make.booking(app, {
    customerId: perera, items: [[plates, 40]], from: '2026-11-20', to: '2026-11-21', menus: [make.plate([rice], 100)],
  });
  app.travel('2026-11-06');
  await make.pay(app, first.id, 1_000_000);
  app.travel('2026-11-10');
  await spend('Vegetables', 200_000);
  app.travel('2026-11-20');
  await make.pay(app, first.id, 500_000, { method: 'bank_transfer', reference: 'TRF-1' });
  app.travel('2026-11-21');
  await spend('Staff payments', 400_000, 'bank_transfer', 'Waiters');
  app.travel('2026-11-25');
  const cheque = await make.pay(app, first.id, 300_000, { method: 'cheque', chequeNumber: '001122', chequeBank: 'Test Bank' });

  app.travel('2026-12-02');
  await app.call('payments:reverse', { requestId: newRequest(), paymentId: cheque.id, reason: 'The bank returned it' });
  const second = await make.booking(app, { customerId: silva, eventDate: '2026-12-20', menus: [make.plate([rice, salad], 10)] });
  app.travel('2026-12-03');
  await make.pay(app, second.id, 250_000);
  app.travel('2026-12-04');
  const fish = await spend('Fish', 120_000);
  app.travel('2026-12-05');
  await app.call('payments:refund', {
    requestId: newRequest(), bookingId: second.id, amountCents: 50_000, entryDate: '2026-12-05', method: 'cash', reference: '', notes: '',
    reason: 'Paid too much',
  });
  app.travel('2026-12-08');
  await app.call('expenses:correct', {
    requestId: newRequest(), expenseId: fish.id, reason: 'Wrong amount', categoryId: categories.get('Fish'), description: 'Market',
    amountCents: 100_000, entryDate: '2026-12-08', method: 'cash', reference: '', notes: '',
  });
  const run = (key, filters = {}) => app.call('reports:run', { key, filters });
  return { app, run, first, second, perera, silva, plates, categories };
}

const rowsOf = (report) => report.sections.flatMap((section) => section.rows);

describe('accounting (Q24, Q25)', () => {
  test('the monthly result is payments received less refunds and expenses (F-09)', async (t) => {
    const { run, app } = await twoMonths(t);
    const { sections: [{ rows }], totals } = await run('monthly-net-cash', { from: '2026-11-15', to: '2026-12-15' });
    assert.deepEqual(rows, [
      { month: '2026-11', receivedCents: 1_800_000, refundedCents: 0, expensesCents: 600_000, netCents: 1_200_000 },
      { month: '2026-12', receivedCents: -50_000, refundedCents: 50_000, expensesCents: 100_000, netCents: -200_000 },
    ]);
    assert.deepEqual(totals, { receivedCents: 1_750_000, refundedCents: 50_000, expensesCents: 700_000, netCents: 1_000_000 });
    const summary = await app.call('reports:monthlySummary', { month: '2026-11' });
    assert.deepEqual(summary.cash, rows[0]);
    assert.deepEqual([summary.months.length, summary.months.at(-1)], [12, rows[0]]);
  });

  test('the ledgers, the method report and the summary show the same money', async (t) => {
    const { run } = await twoMonths(t);
    for (const [period, received, refunded, spent] of [[NOVEMBER, 1_800_000, 0, 600_000], [DECEMBER, -50_000, 50_000, 100_000]]) {
      assert.equal((await run('income-ledger', period)).totals.signedCents, received);
      assert.equal((await run('expense-ledger', period)).totals.signedCents, spent);
      const methods = await run('payment-methods', period);
      assert.deepEqual([methods.totals.receivedCents, methods.totals.refundedCents], [received, refunded]);
      const income = await run('monthly-income', period);
      assert.deepEqual([income.totals.receivedCents, income.totals.refundedCents], [received, refunded]);
      assert.equal((await run('monthly-expenses', period)).totals.amountCents, spent);
    }
    const december = rowsOf(await run('monthly-income', DECEMBER))[0];
    assert.deepEqual([december.cash, december.bank_transfer, december.cheque], [250_000, 0, -300_000]);
  });

  test('a reversal and a correction stay visible with what they cancel', async (t) => {
    const { run } = await twoMonths(t);
    const corrections = rowsOf(await run('refunds-and-reversals', DECEMBER));
    assert.deepEqual(corrections.map((row) => [row.typeText, row.signedCents, row.reason]), [
      ['Payment reversed', -300_000, 'The bank returned it'], ['Refund', -50_000, 'Paid too much'],
    ]);
    assert.match(corrections[0].reversesRef, /^PAY-/);
    const statuses = rowsOf(await run('expense-ledger', DECEMBER)).map((row) => [row.statusText, row.signedCents]);
    assert.deepEqual(statuses, [['Reversed', 120_000], ['Reverses EXP-0003', -120_000], ['Correction', 100_000]]);
  });

  test('the cash book starts where the month before ended, and holds cash only', async (t) => {
    const { run } = await twoMonths(t);
    const november = await run('cash-book', NOVEMBER);
    const december = await run('cash-book', DECEMBER);
    assert.deepEqual([november.openingCents, november.closingCents, november.rowCount], [0, 800_000, 2]);
    assert.deepEqual([december.openingCents, december.closingCents, december.rowCount], [800_000, 900_000, 5]);
    const balances = rowsOf(december).map((row) => row.balanceCents);
    assert.deepEqual(balances, [800_000, 1_050_000, 930_000, 880_000, 1_000_000, 900_000, 900_000]);
    const both = await run('cash-book', { from: NOVEMBER.from, to: DECEMBER.to });
    assert.equal(both.closingCents, december.closingCents);
    const midway = await run('cash-book', { from: '2026-12-03', to: '2026-12-04' });
    assert.deepEqual([midway.openingCents, midway.closingCents], [800_000, 930_000], 'cash of the first day is not counted twice');
    assert.equal(december.openingCents + december.totals.inCents - december.totals.outCents, december.closingCents);
  });

  test('an invoice is never income (F-09)', async (t) => {
    const { app, first } = await twoMonths(t);
    const before = await app.call('reports:monthlySummary', { month: '2026-12' });
    const { fingerprint } = await app.call('invoices:preview', { bookingId: first.id });
    const invoice = await app.call('invoices:issue', { requestId: newRequest(), bookingId: first.id, fingerprint });
    const after = await app.call('reports:monthlySummary', { month: '2026-12' });
    assert.deepEqual(after.cash, before.cash);
    assert.deepEqual([before.invoiced, after.invoiced], [{ count: 0, totalCents: 0 }, { count: 1, totalCents: 2_600_000 }]);
    await app.call('invoices:void', { invoiceId: invoice.id, reason: 'Wrong address' });
    assert.deepEqual((await app.call('reports:monthlySummary', { month: '2026-12' })).invoiced, { count: 0, totalCents: 0 });
  });

  test('food profit is an estimate, and a missing cost is never counted as free (PC-08)', async (t) => {
    const { app, run } = await twoMonths(t);
    const november = await run('menu-profit', NOVEMBER);
    assert.equal(november.isEstimate, true);
    assert.deepEqual(november.totals, { plates: 100, cateringTotalCents: 2_500_000, costCents: 1_500_000, profitCents: 1_000_000, marginPercent: 40 });
    const december = await run('menu-profit', DECEMBER);
    const [row] = rowsOf(december);
    assert.deepEqual([row.costCents, row.profitCents, row.marginPercent, row.missingText], [null, null, null, '1 without a cost']);
    assert.deepEqual([december.totals.cateringTotalCents, december.totals.profitCents], [0, 0]);
    assert.ok(december.notes.some((note) => note.includes('1 of 1')));
    const { foodEstimate } = await app.call('reports:monthlySummary', { month: '2026-12' });
    assert.deepEqual([foodEstimate.bookingCount, foodEstimate.leftOut], [1, 1]);
  });
});

describe('other reports', () => {
  test('what customers owe equals the balance of each booking, past events apart (F-08, PC-18)', async (t) => {
    const { app, run, first, second, perera } = await twoMonths(t);
    const owe = await run('customers-owe');
    assert.deepEqual(owe.sections.map(({ title, rows }) => [title, rows.map((row) => row.outstandingCents)]),
      [['Past events', [1_100_000]], ['Upcoming events', [150_000]]]);
    assert.equal(owe.totals.outstandingCents, (await app.balance(first.id)).outstanding + (await app.balance(second.id)).outstanding);
    assert.deepEqual(rowsOf(owe).map((row) => row.daysSince), [18, null]);
    const balances = await run('customer-balances', { customerId: perera });
    assert.deepEqual([balances.rowCount, balances.totals.owedCents, balances.totals.receivedCents], [1, 1_100_000, 1_500_000]);
    assert.deepEqual(balances.filterLabels, [{ label: 'Customer', value: 'Perera' }]);
    const bookings = await run('bookings', { ...NOVEMBER, paymentStatus: 'part_paid' });
    assert.deepEqual([bookings.totals.billableCents, bookings.totals.outstandingCents], [2_600_000, 1_100_000]);
    assert.equal((await run('bookings', { ...NOVEMBER, paymentStatus: 'paid' })).rowCount, 0);
  });

  test('equipment, overdue, damaged and lost units, and what is free', async (t) => {
    const { app, run, plates } = await twoMonths(t);
    const booking = await make.booking(app, { items: [[plates, 30]], from: '2026-12-09', to: '2026-12-10' });
    app.travel('2026-12-09');
    await make.dispatch(app, booking.id, [[plates, 30]]);
    const free = rowsOf(await run('available-stock', { from: '2026-12-09', to: '2026-12-09', itemId: plates }))[0];
    assert.deepEqual([free.ownedQty, free.onHandQty, free.outQty, free.availableQty], [100, 70, 30, 70]);
    const backThatMorning = rowsOf(await run('available-stock', { from: '2026-12-10', to: '2026-12-10', itemId: plates }))[0];
    assert.equal(backThatMorning.availableQty, 100, 'PC-20: due back on the 10th, so free to go out on the 10th');
    app.travel('2026-12-13');
    const [late] = rowsOf(await run('overdue-returns'));
    assert.deepEqual([late.ref, late.outQty, late.daysLate, late.item.en], [booking.ref, 30, 3, 'Dinner plate']);
    await make.collect(app, booking.id, [[plates, 24, 2]]);
    const lineId = (await make.lineIds(app, booking.id)).get(plates);
    await app.call('rentals:confirmLost', {
      requestId: newRequest(), bookingId: booking.id, lineId, missingId: null, quantity: 4, decision: 'charge', reason: 'Not found at the hall',
    });
    assert.equal((await run('overdue-returns')).rowCount, 0);
    const incidents = await run('damaged-and-lost', DECEMBER);
    assert.deepEqual(rowsOf(incidents).map((row) => [row.typeText, row.quantity]).sort(), [['Damaged', 2], ['Lost', 4]]);
    const lost = rowsOf(incidents).find((row) => row.typeText === 'Lost');
    assert.equal(lost.chargedCents, 4 * 45_000);
    await app.call('rentals:recoverLoss', { requestId: newRequest(), lossId: lost.id, goodQty: 1, damagedQty: 0, reason: 'Found at the hall' });
    const afterFinding = rowsOf(await run('damaged-and-lost', DECEMBER)).find((row) => row.typeText === 'Lost');
    assert.equal(afterFinding.chargedCents, 3 * 45_000, 'the credit for a found unit is taken off');
    const rented = await run('equipment-rented', { from: NOVEMBER.from, to: DECEMBER.to });
    assert.deepEqual([rented.totals.bookedQty, rented.totals.dispatchedQty, rented.totals.rentCents], [70, 30, 70 * 2_500]);
    await make.draft(app, { rentals: [make.rental(plates, 5)], rentalStart: '2026-12-20', rentalEnd: '2026-12-20', eventDate: '2026-12-20' });
    assert.deepEqual((await run('equipment-rented', { from: NOVEMBER.from, to: DECEMBER.to })).totals, rented.totals, 'a draft is not a rental');
  });

  test('the parts of every booking add up to what was charged: plain, damaged, reduced, draft and cancelled', async (t) => {
    const { app, run, plates } = await twoMonths(t);
    const day = { from: '2026-12-09', to: '2026-12-09' };
    const damaged = await make.booking(app, { items: [[plates, 30]], ...day, transportChargeCents: 5_000 });
    app.travel('2026-12-09');
    await make.dispatch(app, damaged.id, [[plates, 30]]);
    await app.call('rentals:confirmLost', {
      requestId: newRequest(), bookingId: damaged.id, lineId: (await make.lineIds(app, damaged.id)).get(plates), missingId: null, quantity: 4, decision: 'charge', reason: 'Broken',
    });
    make.olderPriceCredit(app, damaged.id, 1_000, 'Came late');
    const cancelled = await make.booking(app, { items: [[plates, 10]], ...day });
    await app.call('bookings:cancel', { requestId: newRequest(), id: cancelled.id, version: cancelled.version, reason: 'Moved away' });
    await make.draft(app, { rentals: [make.rental(plates, 5)], rentalStart: day.from, rentalEnd: day.to, eventDate: day.from });

    const { totals, ...report } = await run('bookings', { from: NOVEMBER.from, to: DECEMBER.to });
    const rows = rowsOf(report);
    assert.deepEqual([...new Set(rows.map((row) => row.displayStatus))].sort(), ['cancelled', 'confirmed', 'draft', 'in_progress']);
    for (const row of [...rows, totals]) {
      assert.equal(row.cateringTotalCents + row.rentalTotalCents + row.otherCents + row.laterCents, row.billableCents, row.ref ?? 'totals');
    }
    assert.equal(rows.find((row) => row.ref === damaged.ref).laterCents, 4 * 45_000 - 1_000);
  });

  test('a filter that a report cannot use is refused, not ignored', async (t) => {
    const { app } = await twoMonths(t);
    const refuse = (key, filters, code = 'VALIDATION') => app.refuses('reports:run', { key, filters }, code);
    await refuse('cash-book', { method: 'cheque' });
    await refuse('income-ledger', { from: '2026-12-31', to: '2026-12-01' });
    await refuse('monthly-net-cash', { from: '2001-01-01', to: '2026-12-01' });
    await refuse('income-ledger', { customerId: 999 }, 'NOT_FOUND');
    await refuse('no-such-report', {}, 'NOT_FOUND');
    await refuse('income-ledger', { sql: 'DROP TABLE payments' });
  });

  test('the screen shows the first rows, and totals cover every row', async (t) => {
    const { app } = await twoMonths(t);
    const short = app.services.reports.run({ key: 'income-ledger', filters: { from: NOVEMBER.from, to: DECEMBER.to }, limit: 2 });
    assert.deepEqual([rowsOf(short).length, short.rowCount, short.isShortened, short.totals.signedCents], [2, 5, true, 1_750_000]);
  });
});

describe('Excel (Q25)', () => {
  async function open(app, key, filters) {
    const { fileName, make: makeFile } = app.services.reports.excel({ key, filters });
    const workbook = new Workbook();
    await workbook.xlsx.load(await makeFile());
    const sheet = workbook.worksheets[0];
    const rows = [];
    sheet.eachRow((row) => rows.push(row.values.slice(1)));
    return { fileName, sheet, rows };
  }

  test('every report gives a file with the same totals as the screen', async (t) => {
    const { app, run } = await twoMonths(t);
    for (const { key } of await app.call('reports:list')) {
      const report = await run(key);
      const { rows } = await open(app, key, {});
      assert.equal(rows[0][0], 'Test Catering', key);
      assert.ok(rows[1][0].startsWith(report.title), key);
      if (!report.totals) continue;
      const headings = rows.find((row) => row.length > 1);
      const totals = rows.findLast((row) => row.length > 1);
      for (const [name, value] of Object.entries(report.totals)) {
        const column = report.columns.find((entry) => entry.key === name);
        const index = headings.indexOf(column.type === 'money' ? `${column.label} (${report.currencySymbol})` : column.label);
        assert.ok(index >= 0, `${key}: ${name} has a heading`);
        assert.equal(totals[index] ?? null, column.type === 'money' ? value / 100 : value, `${key}: ${name}`);
      }
    }
  });

  test('amounts are numbers, dates are dates, and a name is never a formula', async (t) => {
    const { app } = await twoMonths(t);
    const { fileName, sheet, rows } = await open(app, 'income-ledger', DECEMBER);
    assert.equal(fileName, 'income-ledger_2026-12-01_to_2026-12-31.xlsx');
    const index = rows.findIndex((row) => row[3] === '=Silva');
    assert.ok(index > 0, 'the customer name is plain text');
    const [date, , , , , , , amount] = rows[index];
    assert.equal(date.toISOString().slice(0, 10), '2026-12-03');
    assert.equal(amount, 2_500);
    assert.equal(sheet.views[0].state, 'frozen');
  });

  test('Sinhala names have their own column and a font that can show them', async (t) => {
    const { app, plates } = await twoMonths(t);
    const { sheet, rows } = await open(app, 'available-stock', { itemId: plates });
    const headings = rows.find((row) => row.length > 1);
    assert.deepEqual(headings.slice(1, 3), ['Item', 'Item (Sinhala)']);
    let found = null;
    sheet.eachRow((row) => row.eachCell((cell) => { if (cell.value === 'පිඟාන') found = cell; }));
    assert.equal(found?.font.name, 'Nirmala UI');
  });
});
