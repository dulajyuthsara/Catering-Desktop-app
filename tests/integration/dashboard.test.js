import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const alertsOf = (app) => app.services.alerts.list();
const kinds = (app) => alertsOf(app).map((alert) => alert.kind);

/** Thirty plates that go out on 9 December and are due back on the 11th. */
async function rentalOut(t, options = {}) {
  const app = createTestApp(t, { today: '2026-12-09' });
  const plates = await make.item(app, { nameEn: 'Dinner plate', openingQuantity: 100, ...options.item });
  const customerId = await make.customer(app, { name: 'Perera', phone: '077 123 4567' });
  const booking = await make.booking(app, { customerId, items: [[plates, 30]], from: '2026-12-09', to: '2026-12-11', eventDate: '2026-12-10' });
  await make.dispatch(app, booking.id, [[plates, 30]]);
  return { app, plates, booking };
}

describe('alerts (Q12, Q13, PC-13)', () => {
  test('a return is announced before, on and after its day, and stops when all is back', async (t) => {
    const { app, plates, booking } = await rentalOut(t);
    assert.deepEqual(kinds(app), []);
    app.travel('2026-12-10');
    assert.deepEqual(kinds(app), ['due_soon']);
    app.travel('2026-12-11');
    assert.deepEqual(kinds(app), ['due_today']);
    app.travel('2026-12-12');
    const [late] = alertsOf(app);
    assert.deepEqual([late.kind, late.tone, late.bookingId], ['overdue', 'danger', booking.id]);
    assert.match(late.title, /30 units from Perera/);
    await make.collect(app, booking.id, [[plates, 30]]);
    assert.deepEqual(kinds(app), []);
  });

  test('each reminder has its own key, and an overdue one returns every day', async (t) => {
    const { app } = await rentalOut(t);
    const keys = [];
    for (const day of ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']) {
      app.travel(day, '08:00');
      const morning = app.services.alerts.due().map((alert) => alert.key);
      app.travel(day, '16:00');
      assert.deepEqual(app.services.alerts.due().map((alert) => alert.key), morning, 'the same reminder all day');
      keys.push(...morning);
    }
    assert.deepEqual([keys.length, new Set(keys).size], [4, 4]);
  });

  test('a Windows notification never shows a phone number', async (t) => {
    const { app } = await rentalOut(t);
    app.travel('2026-12-15');
    const due = app.services.alerts.due();
    assert.deepEqual(Object.keys(due[0]).sort(), ['body', 'key', 'route', 'title']);
    assert.doesNotMatch(JSON.stringify(due), /077/);
    assert.equal(alertsOf(app)[0].phone, '077 123 4567');
  });

  test('missing units are announced near the deadline and nobody is charged by a date (I-10)', async (t) => {
    const { app, plates, booking } = await rentalOut(t);
    app.travel('2026-12-11');
    await make.collect(app, booking.id, [[plates, 25]], { isFinalCollection: true, deadlineOn: '2026-12-18' });
    const owed = (await app.balance(booking.id)).outstanding;
    const missing = () => alertsOf(app).filter((alert) => alert.kind === 'missing');
    app.travel('2026-12-16');
    assert.deepEqual(kinds(app), [], 'nobody is chased before the agreed deadline');
    app.travel('2026-12-17');
    assert.deepEqual(missing().map((alert) => alert.tone), ['warning']);
    app.travel('2026-12-19');
    assert.deepEqual(missing().map((alert) => alert.tone), ['danger']);
    assert.match(missing()[0].title, /Missing: 5 Dinner plate from Perera/);
    assert.equal((await app.balance(booking.id)).outstanding, owed);
  });

  test('low stock follows the threshold and the setting (PC-05)', async (t) => {
    const { app } = await rentalOut(t, { item: { lowStockThreshold: 71 } });
    assert.deepEqual(kinds(app), ['low_stock']);
    assert.match(alertsOf(app)[0].body, /^70 available today/);
    await app.call('settings:updatePreferences', { lowStockAlerts: false });
    assert.deepEqual(kinds(app), []);
  });

  test('a shortage found by a stock count names the bookings to call', async (t) => {
    const { app, plates } = await rentalOut(t);
    const later = await make.booking(app, { items: [[plates, 90]], from: '2026-12-20' });
    await app.call('items:adjustStock', { requestId: newRequest(), itemId: plates, type: 'disposal', quantity: 20, reason: 'Sold' });
    const conflict = alertsOf(app).find((alert) => alert.kind === 'conflict');
    assert.match(conflict.title, /Short of 10 Dinner plate on 20 Dec 2026/);
    assert.match(conflict.body, new RegExp(later.ref));
  });
});

describe('dashboard', () => {
  test('the tiles agree with the boards and reports they open', async (t) => {
    const { app, booking } = await rentalOut(t);
    await make.pay(app, booking.id, 25_000);
    await make.draft(app, { eventDate: '2026-12-12' });
    app.travel('2026-12-11');
    const summary = await app.call('dashboard:summary');
    assert.deepEqual([summary.outUnits, summary.outBookings, summary.dueUnits, summary.overdueUnits], [30, 1, 30, 0]);
    assert.equal(summary.upcoming, 0, 'a draft is not an upcoming booking');
    assert.equal(summary.owedCents, (await app.balance(booking.id)).outstanding);
    assert.equal(summary.owedCents, (await app.call('reports:run', { key: 'customers-owe' })).totals.outstandingCents);
    assert.deepEqual(summary.cash, (await app.call('reports:monthlySummary')).cash);
    assert.equal((await app.call('rentals:returnBoard', { view: 'today' })).total, summary.dueBookings);
    app.travel('2026-12-12');
    const { overdueUnits, dueUnits } = await app.call('dashboard:summary');
    assert.deepEqual([overdueUnits, dueUnits], [30, 0]);
    assert.deepEqual(await app.call('dashboard:badges'), { dispatch: 0, returns: 1, overdue: 1, losses: 0, backup: null });
  });

  test('KI-05: overdue units recorded as missing are counted apart', async (t) => {
    const { app, plates, booking } = await rentalOut(t, { item: { openingQuantity: 120 } });
    const other = await make.booking(app, { items: [[plates, 20]], from: '2026-12-09', to: '2026-12-11' });
    await make.dispatch(app, other.id, [[plates, 20]]);
    app.travel('2026-12-11');
    await make.collect(app, booking.id, [[plates, 25]], { isFinalCollection: true, deadlineOn: '2026-12-18' });
    let summary = await app.call('dashboard:summary');
    assert.deepEqual([summary.overdueUnits, summary.overdueMissingUnits], [0, 0], 'not overdue on the return day');
    app.travel('2026-12-12');
    summary = await app.call('dashboard:summary');
    assert.deepEqual([summary.overdueUnits, summary.overdueMissingUnits, summary.overdueBookings], [25, 5, 2]);
    const board = await app.call('rentals:returnBoard', { view: 'overdue' });
    assert.equal(board.rows.reduce((sum, row) => sum + row.outQty - row.missingQty, 0), summary.overdueUnits - summary.overdueMissingUnits,
      'the tile number is what the overdue board asks staff to collect');
  });

  test('coming up lists work that is still to do, without drafts', async (t) => {
    const { app, plates, booking } = await rentalOut(t);
    const next = await make.booking(app, { items: [[plates, 10]], from: '2026-12-14' });
    await make.draft(app, { eventDate: '2026-12-12' });
    const entries = (await app.call('dashboard:comingUp')).map((entry) => [entry.date, entry.kind, entry.ref]);
    assert.deepEqual(entries.slice(0, 2), [['2026-12-10', 'event', booking.ref], ['2026-12-11', 'collect', booking.ref]]);
    assert.deepEqual(entries.slice(2).map((entry) => entry[1]).sort(), ['collect', 'dispatch', 'event']);
    assert.ok(entries.slice(2).every((entry) => entry[2] === next.ref));
  });

  test('charts cover twelve months, with empty months as zero', async (t) => {
    const { app, booking } = await rentalOut(t);
    await make.pay(app, booking.id, 25_000);
    const charts = await app.call('dashboard:charts');
    assert.deepEqual([charts.cash.length, charts.bookings.length], [12, 12]);
    assert.deepEqual([charts.cash[0].month, charts.cash[0].netCents, charts.cash[11].receivedCents], ['2026-01', 0, 25_000]);
    assert.deepEqual(charts.bookings.at(-1), { month: '2026-12', count: 1 });
    assert.deepEqual(charts.payments, [{ status: 'part_paid', count: 1 }]);
  });

  test('the expense bars show the largest categories and add up to the month', async (t) => {
    const app = createTestApp(t, { today: '2026-12-09' });
    const categories = (await app.call('expenseCategories:list')).slice(0, 8);
    const amounts = categories.map((_, index) => (index + 1) * 10_000);
    for (const [index, { id }] of categories.entries()) {
      await app.call('expenses:record', {
        requestId: newRequest(), categoryId: id, description: 'Test', amountCents: amounts[index], entryDate: '2026-12-09', method: 'cash', reference: '', notes: '',
      });
    }
    const { expenses } = await app.call('dashboard:charts');
    assert.deepEqual(expenses.map((row) => row.amountCents), [80_000, 70_000, 60_000, 50_000, 40_000, 30_000, 30_000]);
    assert.equal(expenses.at(-1).categoryName, '2 other categories');
    assert.equal(expenses.reduce((sum, row) => sum + row.amountCents, 0), amounts.reduce((sum, cents) => sum + cents, 0));
  });
});
