import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const actions = ({ rows }) => rows.map((row) => row.action);

describe('activity log (S-03)', () => {
  test('the day is the day in Colombo, not in UTC (S-11)', async (t) => {
    const app = createTestApp(t, { today: '2026-12-01' });
    app.travel('2026-12-08', '00:10');
    await make.customer(app, { name: 'Early' });
    app.travel('2026-12-08', '23:50');
    await make.customer(app, { name: 'Late' });
    app.travel('2026-12-09', '00:10');
    await make.customer(app, { name: 'Next day' });
    const day = await app.call('activity:list', { from: '2026-12-08', to: '2026-12-08' });
    assert.equal(day.total, 2);
    assert.match(day.rows[0].summary, /Late/);
    assert.match(day.rows[1].summary, /Early/);
  });

  test('it can be narrowed by person, by area and to corrections', async (t) => {
    const app = createTestApp(t, { today: '2026-12-08' });
    const item = await make.item(app);
    const booking = await make.booking(app, { items: [[item, 5]] });
    app.services.operators.select({ operatorId: 2 });
    const payment = await make.pay(app, booking.id, 5_000);
    await app.call('payments:reverse', { requestId: newRequest(), paymentId: payment.id, reason: 'Entered twice' });
    assert.deepEqual(await app.call('activity:operators'), ['Kamala', 'Nimal']);
    assert.deepEqual(actions(await app.call('activity:list', { operator: 'Kamala' })), ['payment.reversed', 'payment.recorded']);
    assert.deepEqual(actions(await app.call('activity:list', { area: 'money' })), ['payment.reversed', 'payment.recorded']);
    assert.deepEqual(actions(await app.call('activity:list', { area: 'bookings' })), ['booking.confirmed', 'booking.created']);
    const corrections = await app.call('activity:list', { correctionsOnly: true });
    assert.deepEqual(corrections.rows.map((row) => [row.action, row.reason]), [['payment.reversed', 'Entered twice']]);
    assert.equal((await app.call('activity:list', { search: 'entered TWICE' })).total, 1);
    assert.equal((await app.call('activity:list', { search: '100%' })).total, 0);
    await app.refuses('activity:list', { area: "x' OR 1=1" }, 'VALIDATION');
  });

  test('every action that is written belongs to one area', async (t) => {
    const app = createTestApp(t, { today: '2026-12-08' });
    const item = await make.item(app);
    const menu = await make.menuItem(app);
    const booking = await make.booking(app, { items: [[item, 5]], from: '2026-12-08', menus: [make.plate([menu], 2)] });
    await make.dispatch(app, booking.id, [[item, 5]]);
    await make.collect(app, booking.id, [[item, 4, 1]]);
    await make.pay(app, booking.id, 100);
    const areas = ['bookings', 'customers', 'catalogue', 'trips', 'money', 'invoices', 'backup', 'settings'];
    const { total } = await app.call('activity:list', {});
    let counted = 0;
    for (const area of areas) counted += (await app.call('activity:list', { area })).total;
    assert.equal(counted, total);
  });

  test('a change shows what was there before and after', async (t) => {
    const app = createTestApp(t, { today: '2026-12-08' });
    const id = await make.item(app, { openingQuantity: 10 });
    await app.call('items:adjustStock', { requestId: newRequest(), itemId: id, type: 'count_decrease', quantity: 3, reason: 'Counted again' });
    const [entry] = (await app.call('activity:list', { correctionsOnly: true })).rows;
    assert.deepEqual([entry.before.onHandQty, entry.after.onHandQty, entry.reason, entry.operator], [10, 7, 'Counted again', 'Nimal']);
  });

  test('a new or removed logo is logged and counts as a change to back up, and the recovery code never shows (M4)', async (t) => {
    const app = createTestApp(t, { today: '2026-12-08' });
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
    const before = app.commits;
    app.services.settings.setLogo(png);
    assert.ok(app.commits > before, 'a committed change starts the backup after changes');
    assert.deepEqual([app.lastAudit().action, app.lastAudit().summary], ['settings.changed', 'Changed the business logo']);
    await app.call('settings:removeLogo', {});
    assert.equal(app.lastAudit().summary, 'Removed the business logo');
    await app.call('operators:setPassword', { id: 1, password: 'first-secret' });
    await app.call('operators:setPassword', { id: 2, password: 'second-secret' });
    await app.call('operators:enableSignIn', {});
    const logged = (await app.call('activity:list', {})).rows.map((row) => JSON.stringify(row));
    assert.ok(logged.every((text) => !text.includes('recoveryHash')), 'the recovery code stays out of the log');
  });
});
