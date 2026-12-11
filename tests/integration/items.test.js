import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const adjust = (app, itemId, type, quantity, reason = 'Stock count') => app.call('items:adjustStock', {
  requestId: newRequest(), itemId, type, quantity, reason,
});

describe('physical stock (I-01, I-02)', () => {
  test('opening stock is a recorded movement', async (t) => {
    const app = createTestApp(t);
    const id = await make.item(app, { openingQuantity: 200 });
    assert.deepEqual(app.stock(id), { onHand: 200, damaged: 0, out: 0, owned: 200 });
    const { rows } = await app.call('items:movements', { itemId: id });
    assert.deepEqual(rows.map((row) => [row.type, row.onHandDelta, row.operator]), [['opening', 200, 'Nimal']]);
    app.reconcile();
  });

  test('ST-03: more than the store holds cannot be removed', async (t) => {
    const app = createTestApp(t);
    const id = await make.item(app, { openingQuantity: 10 });
    await app.refuses('items:adjustStock',
      { requestId: newRequest(), itemId: id, type: 'count_decrease', quantity: 11, reason: 'Count' }, 'NOT_ENOUGH_STOCK');
    await adjust(app, id, 'count_decrease', 10);
    assert.deepEqual(app.stock(id), { onHand: 0, damaged: 0, out: 0, owned: 0 });
    app.reconcile();
  });

  test('ST-04 and ST-05: repairing and writing off damaged units', async (t) => {
    const app = createTestApp(t);
    const id = await make.item(app, { openingQuantity: 100 });
    await adjust(app, id, 'damage_in_store', 10, 'Shelf fell');
    assert.deepEqual(app.stock(id), { onHand: 90, damaged: 10, out: 0, owned: 100 });
    await adjust(app, id, 'repair', 4, 'Welded');
    assert.deepEqual(app.stock(id), { onHand: 94, damaged: 6, out: 0, owned: 100 });
    await adjust(app, id, 'write_off', 6, 'Beyond repair');
    assert.deepEqual(app.stock(id), { onHand: 94, damaged: 0, out: 0, owned: 94 });
    await app.refuses('items:adjustStock',
      { requestId: newRequest(), itemId: id, type: 'repair', quantity: 1, reason: 'None left' }, 'NOT_ENOUGH_STOCK');
    app.reconcile();
  });

  test('ST-07: the same request twice makes one movement', async (t) => {
    const app = createTestApp(t);
    const id = await make.item(app, { openingQuantity: 50 });
    const input = { requestId: newRequest(), itemId: id, type: 'purchase', quantity: 20, reason: 'Bought' };
    const first = await app.call('items:adjustStock', input);
    app.restart();
    assert.deepEqual(await app.call('items:adjustStock', input), first);
    assert.equal(app.stock(id).owned, 70);
    await app.refuses('items:adjustStock', { ...input, quantity: 30 }, 'REQUEST_REUSED');
  });

  test('the database itself refuses a quantity change without a movement', async (t) => {
    const app = createTestApp(t);
    const id = await make.item(app, { openingQuantity: 50 });
    assert.throws(() => app.db.prepare('UPDATE items SET on_hand_qty = 60 WHERE id = ?').run(id), /only through stock movements/);
    assert.throws(() => app.db.prepare('UPDATE stock_movements SET on_hand_delta = 60').run(), /permanent/);
    assert.throws(() => app.db.prepare('DELETE FROM stock_movements').run(), /permanent/);
    assert.throws(() => app.db.prepare(
      `INSERT INTO stock_movements (item_id, type, on_hand_delta, moved_on, operator, created_at)
       VALUES (?, 'dispatch', -5, '2026-12-01', 'x', 'x')`,
    ).run(id), /CHECK/, 'a dispatch must move units to "out", not make them vanish');
    app.reconcile();
  });

  test('ST-06: a failure after the movement saves nothing', async (t) => {
    const app = createTestApp(t);
    const id = await make.item(app, { openingQuantity: 50 });
    const before = app.fingerprint();
    app.context.audit = () => { throw new Error('simulated failure'); };
    const result = await app.registry.call('items:adjustStock',
      { requestId: newRequest(), itemId: id, type: 'purchase', quantity: 5, reason: 'Bought' });
    assert.equal(result.error.code, 'UNEXPECTED');
    assert.doesNotMatch(result.error.message, /simulated/, 'technical text stays in the log');
    assert.equal(app.fingerprint(), before);
  });
});

describe('items', () => {
  test('Q3, ST-08: a warning appears only below the number set for that item', async (t) => {
    const app = createTestApp(t);
    const ids = [];
    for (const openingQuantity of [19, 20, 21]) ids.push(await make.item(app, { openingQuantity, lowStockThreshold: 20 }));
    await make.item(app, { openingQuantity: 1, lowStockThreshold: null });
    const { rows } = await app.call('items:list', { stock: 'low' });
    assert.deepEqual(rows.map((row) => row.id), [ids[0]]);
  });

  test('Q17: finds Sinhala and English names', async (t) => {
    const app = createTestApp(t);
    const cups = await make.item(app, { nameEn: 'Tea cups', nameSi: 'කෝප්ප' });
    const sinhalaOnly = await make.item(app, { nameEn: '', nameSi: 'ශ්\u200Dරී සෙට්' });
    const find = async (search) => (await app.call('items:list', { search })).rows.map((row) => row.id);
    assert.deepEqual(await find('CUPS'), [cups]);
    assert.deepEqual(await find('කෝප්ප'), [cups], 'decomposed spelling');
    assert.deepEqual(await find('ශ්රී'), [sinhalaOnly], 'without the joiner');
    assert.deepEqual(await find('%'), [], 'a wildcard is ordinary text');
    const item = await app.call('items:get', { id: sinhalaOnly });
    assert.ok(item.nameSi.includes('\u200D'));
  });

  test('an unused item can be deleted, one with history only archived', async (t) => {
    const app = createTestApp(t);
    const used = await make.item(app, { openingQuantity: 5 });
    const unused = await make.item(app, { openingQuantity: 0 });
    await app.refuses('items:remove', { id: used }, 'INVALID_STATE');
    await app.call('items:remove', { id: unused });
    await app.call('items:setArchived', { id: used, archived: true });
    assert.equal((await app.call('items:list', {})).total, 0);
    assert.equal((await app.call('items:list', { status: 'archived' })).total, 1);
  });

  test('detects an edit made on old information', async (t) => {
    const app = createTestApp(t);
    const id = await make.item(app);
    const item = await app.call('items:get', { id });
    const edit = {
      id, version: item.version, code: item.code, nameEn: 'Dinner plate', nameSi: '', description: '', categoryId: item.categoryId,
      rentalPriceCents: 3_000, replacementPriceCents: null, lowStockThreshold: null,
    };
    await app.call('items:update', edit);
    await app.refuses('items:update', edit, 'STALE_VERSION');
    assert.match(app.lastAudit().before_json, /2500/);
  });

  test('refuses bad payloads before they reach a service', async (t) => {
    const app = createTestApp(t);
    const categoryId = await make.itemCategory(app);
    const good = {
      requestId: newRequest(), code: 'X-1', nameEn: 'Plate', nameSi: '', description: '', categoryId,
      rentalPriceCents: 100, replacementPriceCents: null, lowStockThreshold: null, openingQuantity: 1,
    };
    for (const bad of [
      { rentalPriceCents: 10.5 }, { rentalPriceCents: '100' }, { rentalPriceCents: -1 }, { openingQuantity: 1.5 },
      { openingQuantity: Number.MAX_SAFE_INTEGER }, { nameEn: '', nameSi: '' }, { nameEn: 'x'.repeat(5_000) },
      { surprise: true }, { categoryId: '1; DROP TABLE items' }, { requestId: 'short' },
    ]) await app.refuses('items:create', { ...good, ...bad }, 'VALIDATION');
    const { description: _description, ...incomplete } = good;
    await app.refuses('items:create', incomplete, 'VALIDATION');
    await app.refuses('items:explode', {}, 'UNKNOWN_METHOD');
    assert.equal((await app.call('items:list', { sort: 'id; DROP TABLE items', search: "' OR 1=1 --" })).total, 0);
  });

  test('a category in use cannot be archived or deleted', async (t) => {
    const app = createTestApp(t);
    const categoryId = await make.itemCategory(app, 'Plates');
    await make.item(app, { categoryId });
    await app.refuses('itemCategories:remove', { id: categoryId }, 'INVALID_STATE');
    await app.refuses('itemCategories:setArchived', { id: categoryId, archived: true }, 'INVALID_STATE');
    await app.refuses('itemCategories:create', { requestId: newRequest(), nameEn: 'PLATES', nameSi: '', description: '' }, 'VALIDATION');
  });
});

describe('setup and people', () => {
  test('a new installation is empty except for the nine expense categories (Q23)', async (t) => {
    const app = createTestApp(t, { setUp: false });
    assert.equal((await app.registry.call('items:list', {})).error.code, 'SIGN_IN_REQUIRED');
    app.services.settings.completeSetup({ business: {}, operators: [{ name: 'Nimal' }], preferences: {}, backup: {} });
    const count = (table) => app.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
    assert.equal(count('expense_categories'), 9);
    for (const table of ['items', 'menu_items', 'customers', 'bookings', 'payments', 'expenses']) assert.equal(count(table), 0);
    assert.throws(() => app.services.settings.completeSetup({ business: {}, operators: [], preferences: {}, backup: {} }), /already set up/);
  });

  test('nothing is saved without a name on it', async (t) => {
    const app = createTestApp(t);
    await app.call('session:signOut', {});
    await app.refuses('itemCategories:create', { requestId: newRequest(), nameEn: 'A', nameSi: '', description: '' }, 'NO_OPERATOR');
  });

  test('optional sign-in blocks business calls, limits guessing and can be recovered', async (t) => {
    const app = createTestApp(t);
    await app.refuses('operators:enableSignIn', {}, 'INVALID_STATE');
    await app.call('operators:setPassword', { id: 1, password: 'first-secret' });
    await app.call('operators:setPassword', { id: 2, password: 'second-secret' });
    const { recoveryCode } = await app.call('operators:enableSignIn', {});
    await app.refuses('operators:enableSignIn', {}, 'INVALID_STATE'); // SL-1: the recovery code is not replaced quietly
    await app.call('session:signOut', {});
    await app.refuses('items:list', {}, 'SIGN_IN_REQUIRED');
    await app.refuses('session:select', { operatorId: 1 }, 'SIGN_IN_REQUIRED');
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await app.refuses('session:signIn', { operatorId: 1, password: 'wrong' }, 'WRONG_PASSWORD');
    }
    await app.refuses('session:signIn', { operatorId: 1, password: 'first-secret' }, 'TOO_MANY_ATTEMPTS');
    app.travel('2026-12-01', '10:05');
    await app.call('session:signIn', { operatorId: 1, password: 'first-secret' });
    await app.call('items:list', {});
    await app.call('session:signOut', {});
    await app.call('session:recover', { operatorId: 2, recoveryCode: recoveryCode.toLowerCase(), password: 'new-secret' });
    const stored = JSON.stringify(app.db.prepare('SELECT * FROM operators').all())
      + JSON.stringify(app.db.prepare('SELECT * FROM activity_logs').all())
      + JSON.stringify(app.db.prepare('SELECT * FROM business_settings').all());
    assert.doesNotMatch(stored, /secret/);
    assert.ok(!stored.includes(recoveryCode.replaceAll('-', '')));
    assert.equal((await app.call('settings:get', {})).security.recoveryHash, undefined);
  });

  test('a partial settings change leaves everything else as it was', async (t) => {
    const app = createTestApp(t);
    await app.call('settings:updatePreferences', { printerName: 'Office printer' });
    await app.call('settings:updatePreferences', { reminderDaysBefore: 2 });
    const { preferences } = await app.call('settings:get', {});
    assert.equal(preferences.printerName, 'Office printer');
    assert.equal(preferences.reminderDaysBefore, 2);
    assert.equal(preferences.notificationTime, '08:00');
  });

  test('F-03: the next invoice number can only move forward', async (t) => {
    const app = createTestApp(t);
    await app.call('settings:setInvoiceNumbering', { prefix: 'INV-', nextNumber: 120 });
    assert.equal((await app.call('settings:get', {})).invoiceNumbering.nextNumber, 'INV-0120');
    await app.refuses('settings:setInvoiceNumbering', { prefix: 'INV-', nextNumber: 119 }, 'VALIDATION');
    assert.throws(() => app.db.prepare("UPDATE number_sequences SET last_value = 5 WHERE name = 'invoice'").run(), /never go back/);
  });
});
