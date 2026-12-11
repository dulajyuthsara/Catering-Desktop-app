import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, newRequest } from '../helpers/test-app.js';

let counter = 0;
const unique = () => { counter += 1; return counter; };

/** Synthetic food. Override only what a test is about. */
const make = {
  async category(app, nameEn = `Food group ${unique()}`) {
    return (await app.call('menuCategories:create', { requestId: newRequest(), nameEn, nameSi: '', description: '' })).id;
  },

  async details(app, { categoryId, ...details } = {}) {
    const number = unique();
    return {
      code: `M-${number}`, nameEn: `Dish ${number}`, nameSi: '', categoryId: categoryId ?? await make.category(app),
      description: '', servingUnit: '1 portion', sellingPriceCents: 10_000, costCents: 6_000, notes: '', ...details,
    };
  },

  async food(app, details) {
    return (await app.call('menuItems:create', { requestId: newRequest(), ...await make.details(app, details) })).id;
  },

  /** Rice, chicken, dhal and salad: 550.00 a plate, costing 278.50 (the example of the costing skill). */
  async plate(app) {
    const categoryId = await make.category(app);
    const items = [];
    for (const [nameEn, sellingPriceCents, costCents] of [
      ['Rice', 12_000, 5_500], ['Chicken curry', 28_000, 16_500], ['Dhal', 8_000, 3_000], ['Salad', 7_000, 2_850],
    ]) items.push({ menuItemId: await make.food(app, { categoryId, nameEn, sellingPriceCents, costCents }), portions: 1 });
    return items;
  },

  async template(app, details) {
    return (await app.call('costing:saveTemplate', {
      requestId: newRequest(), name: 'Lunch plate', servings: 100, agreedPriceCents: null, notes: '', ...details,
    })).id;
  },

  /** A booking with one plate, written directly because this module does not own bookings. */
  booking(app, { id, nameEn, nameSi, sellingPriceCents, costCents }) {
    app.db.exec(`
      INSERT INTO customers (id, ref, name, phone, search_key, name_key, phone_key, created_at, updated_at)
        VALUES (1, 'CUS-0001', 'Test Customer', '0110000000', 'test', 'test', '0110000000', 'x', 'x');
      INSERT INTO bookings (id, ref, customer_id, event_name, event_date, catering_total_cents, contract_total_cents,
          search_key, created_by, created_at, updated_at)
        VALUES (1, 'BK-0001', 1, 'Test event', '2026-12-20', 1000000, 1000000, 'test', 'Nimal', 'x', 'x');
      INSERT INTO booking_menus (id, booking_id, name, servings, calculated_price_cents, agreed_price_cents, sort_order)
        VALUES (1, 1, 'Lunch', 100, 10000, 10000, 1);
      UPDATE bookings SET status = 'confirmed', confirmed_at = 'x' WHERE id = 1;`);
    app.db.prepare(
      `INSERT INTO booking_menu_items (booking_menu_id, menu_item_id, name_en, name_si, portions, unit_price_cents,
         unit_cost_cents, sort_order) VALUES (1, ?, ?, ?, 1, ?, ?, 1)`,
    ).run(id, nameEn, nameSi, sellingPriceCents, costCents);
  },
};

const rowsOf = (app, ...tables) => JSON.stringify(tables.map((table) => app.db.prepare(`SELECT * FROM ${table}`).all()));

const EDIT_FIELDS = [
  'id', 'version', 'code', 'nameEn', 'nameSi', 'categoryId', 'description', 'servingUnit', 'sellingPriceCents', 'costCents', 'notes',
];

/** Opens an item and saves it with some values changed, like the form does. */
async function edit(app, id, changes) {
  const item = await app.call('menuItems:get', { id });
  const input = { ...Object.fromEntries(EDIT_FIELDS.map((field) => [field, item[field]])), ...changes };
  await app.call('menuItems:update', input);
  return input;
}

describe('food menu (Q7, Q17, Q31)', () => {
  test('a new item shows its estimated profit per serving', async (t) => {
    const app = createTestApp(t);
    const categoryId = await make.category(app, 'Curries');
    const id = await make.food(app, { categoryId, nameEn: 'Dhal curry', sellingPriceCents: 50_000, costCents: 33_000 });
    const { rows: [row], total } = await app.call('menuItems:list', {});
    assert.deepEqual([total, row.id, row.servingUnit], [1, id, '1 portion']);
    assert.deepEqual([row.categoryNameEn, row.categoryNameSi], ['Curries', '']);
    assert.deepEqual([row.sellingPriceCents, row.costCents, row.profitCents], [50_000, 33_000, 17_000]);
    assert.deepEqual([row.marginPercent, row.markupPercent], [34, 51.52]);
    const audit = app.lastAudit();
    assert.deepEqual([audit.action, audit.entity_id, audit.operator], ['menu_item.created', id, 'Nimal']);
    app.reconcile();
  });

  test('PC-08: a cost that is not set is different from a cost of zero', async (t) => {
    const app = createTestApp(t);
    const notSet = await make.food(app, { costCents: null });
    const free = await make.food(app, { costCents: 0 });
    const figures = async (id) => {
      const item = await app.call('menuItems:get', { id });
      return [item.costCents, item.profitCents, item.marginPercent, item.markupPercent];
    };
    assert.deepEqual(await figures(notSet), [null, null, null, null]);
    assert.deepEqual(await figures(free), [0, 10_000, 100, null]);
    assert.deepEqual((await app.call('menuItems:list', { cost: 'missing' })).rows.map((row) => row.id), [notSet]);
    await edit(app, notSet, { costCents: 0 });
    await edit(app, free, { costCents: null });
    assert.deepEqual(await figures(notSet), [0, 10_000, 100, null]);
    assert.deepEqual(await figures(free), [null, null, null, null]);
  });

  test('sorts by any figure, and keeps items without a cost last', async (t) => {
    const app = createTestApp(t);
    const [curries, sweets] = [await make.category(app, 'Curries'), await make.category(app, 'Sweets')];
    await make.food(app, { nameEn: 'Apple', code: 'C', categoryId: sweets, sellingPriceCents: 10_000, costCents: 9_000 });
    await make.food(app, { nameEn: 'banana', code: 'b', categoryId: curries, sellingPriceCents: 30_000, costCents: null });
    await make.food(app, { nameEn: 'Cherry', code: 'A', categoryId: sweets, sellingPriceCents: 20_000, costCents: 10_000 });
    const order = async (sort, direction) => (await app.call('menuItems:list', { sort, direction }))
      .rows.map((row) => row.nameEn[0]).join('');
    for (const [sort, direction, expected] of [
      ['name', 'desc', 'CbA'], ['code', 'asc', 'CbA'], ['category', 'asc', 'bAC'], ['price', 'desc', 'bCA'],
      ['cost', 'asc', 'ACb'], ['cost', 'desc', 'CAb'], ['margin', 'asc', 'ACb'], ['margin', 'desc', 'CAb'],
      ['id; DROP TABLE menu_items', 'asc', 'AbC'],
    ]) assert.equal(await order(sort, direction), expected, `${sort} ${direction}`);
    const page = await app.call('menuItems:list', { sort: 'price', page: 2, pageSize: 2 });
    assert.deepEqual([page.rows.length, page.total, page.rows[0].nameEn], [1, 3, 'banana']);
    assert.equal((await app.call('menuItems:list', { categoryId: sweets })).total, 2);
  });

  test('Q17: a Sinhala-only name keeps its joiner and is found with or without it', async (t) => {
    const app = createTestApp(t);
    const nameSi = 'ෆ්\u200Dරයිඩ් රයිස්';
    const friedRice = await make.food(app, { nameEn: '', nameSi });
    const chicken = await make.food(app, { nameEn: 'Chicken (Spicy)', nameSi: 'කුකුල් මස් කරිය' });
    const find = async (search) => (await app.call('menuItems:list', { search })).rows.map((row) => row.id);
    assert.deepEqual(await find('ෆ්\u200Dරයිඩ්'), [friedRice], 'with the joiner');
    assert.deepEqual(await find('ෆ්රයිඩ්'), [friedRice], 'without the joiner');
    assert.deepEqual(await find('මස්'), [chicken]);
    assert.deepEqual(await find('SPICY'), [chicken]);
    assert.deepEqual(await find('%'), [], 'a wildcard is ordinary text');
    assert.deepEqual((await app.call('menuItems:pick', { search: 'ෆ්රයිඩ්' })).map((row) => row.id), [friedRice]);
    app.restart();
    const item = await app.call('menuItems:get', { id: friedRice });
    assert.equal(item.nameSi, nameSi);
    assert.equal(item.nameSi.codePointAt(2), 0x200D);
    const { lines } = await app.call('costing:calculate', {
      servings: 1, agreedPriceCents: null, items: [{ menuItemId: friedRice, portions: 1 }],
    });
    assert.deepEqual([lines[0].nameEn, lines[0].nameSi], ['', nameSi]);
  });

  test('the same request twice makes one item', async (t) => {
    const app = createTestApp(t);
    const input = { requestId: newRequest(), ...await make.details(app) };
    const first = await app.call('menuItems:create', input);
    app.restart();
    assert.deepEqual(await app.call('menuItems:create', input), first);
    assert.equal((await app.call('menuItems:list', { status: 'all' })).total, 1);
    await app.refuses('menuItems:create', { ...input, costCents: 1 }, 'REQUEST_REUSED');
  });

  test('detects an edit made on old information, and records what changed', async (t) => {
    const app = createTestApp(t);
    const id = await make.food(app, { costCents: null });
    const input = await edit(app, id, { sellingPriceCents: 12_000, costCents: 7_000 });
    const audit = app.lastAudit();
    assert.equal(audit.action, 'menu_item.updated');
    assert.equal(JSON.parse(audit.before_json).costCents, null);
    assert.equal(JSON.parse(audit.after_json).costCents, 7_000);
    await app.refuses('menuItems:update', input, 'STALE_VERSION');
    await app.refuses('menuItems:update', { ...input, id: 999 }, 'NOT_FOUND');
  });

  test('suggests the next code and refuses a code in use', async (t) => {
    const app = createTestApp(t);
    assert.equal(await app.call('menuItems:suggestCode', {}), 'FD-001');
    const id = await make.food(app, { code: 'FD-009' });
    await app.call('menuItems:setArchived', { id, archived: true });
    assert.equal(await app.call('menuItems:suggestCode', {}), 'FD-010', 'an archived item keeps its code');
    const details = await make.details(app, { code: 'fd-009' });
    const error = await app.refuses('menuItems:create', { requestId: newRequest(), ...details }, 'VALIDATION');
    assert.equal(error.details.fields.code, 'Already used');
  });

  test('needs a category that is in use', async (t) => {
    const app = createTestApp(t);
    const details = await make.details(app);
    await app.call('menuCategories:setArchived', { id: details.categoryId, archived: true });
    await app.refuses('menuItems:create', { requestId: newRequest(), ...details }, 'VALIDATION');
    await app.refuses('menuItems:create', { requestId: newRequest(), ...details, categoryId: 999 }, 'VALIDATION');
  });

  test('refuses bad payloads before they reach a service', async (t) => {
    const app = createTestApp(t);
    const good = { requestId: newRequest(), ...await make.details(app) };
    for (const bad of [
      { sellingPriceCents: 10.5 }, { sellingPriceCents: '100' }, { sellingPriceCents: -1 }, { sellingPriceCents: null },
      { costCents: -1 }, { costCents: 0.5 }, { costCents: '' }, { nameEn: '', nameSi: ' ' }, { code: ' ' },
      { servingUnit: '' }, { surprise: true },
    ]) await app.refuses('menuItems:create', { ...good, ...bad }, 'VALIDATION');
    for (const field of ['costCents', 'notes', 'description', 'nameSi']) {
      const { [field]: _left, ...incomplete } = good;
      await app.refuses('menuItems:create', incomplete, 'VALIDATION');
    }
    await app.call('menuItems:create', good);
  });

  test('S-03: nothing is saved without a name on it, or without its activity entry', async (t) => {
    const app = createTestApp(t);
    const item = { requestId: newRequest(), ...await make.details(app) };
    const template = {
      requestId: newRequest(), name: 'Lunch', servings: 1, agreedPriceCents: null, notes: '', items: await make.plate(app),
    };
    await app.call('session:signOut', {});
    await app.refuses('menuItems:create', item, 'NO_OPERATOR');
    await app.refuses('costing:saveTemplate', template, 'NO_OPERATOR');
    await app.call('session:select', { operatorId: 1 });
    app.context.audit = () => { throw new Error('simulated failure'); };
    await app.refuses('menuItems:create', item, 'UNEXPECTED');
    await app.refuses('costing:saveTemplate', template, 'UNEXPECTED');
  });

  test('an archived item is not offered, and can be restored', async (t) => {
    const app = createTestApp(t);
    const [id, other] = [await make.food(app), await make.food(app)];
    const offered = async () => (await app.call('menuItems:pick', {})).map((item) => item.id);
    assert.deepEqual(await offered(), [id, other]);
    assert.equal((await app.call('menuItems:pick', { limit: 1 })).length, 1);
    await app.call('menuItems:setArchived', { id, archived: true });
    assert.deepEqual(await offered(), [other]);
    assert.deepEqual((await app.call('menuItems:list', { status: 'archived' })).rows.map((row) => row.id), [id]);
    assert.equal((await app.call('menuItems:list', { status: 'all' })).total, 2);
    await app.call('menuItems:setArchived', { id, archived: false });
    assert.equal(app.lastAudit().action, 'menu_item.restored');
    assert.deepEqual(await offered(), [id, other]);
  });

  test('only an item that was never used can be deleted', async (t) => {
    const app = createTestApp(t);
    const [unused, onPlate, booked] = [await make.food(app), await make.food(app), await make.food(app)];
    const templateId = await make.template(app, { name: 'Lunch', items: [{ menuItemId: onPlate, portions: 2 }] });
    make.booking(app, await app.call('menuItems:get', { id: booked }));

    const plateItem = await app.call('menuItems:get', { id: onPlate });
    assert.deepEqual([plateItem.canDelete, plateItem.bookingCount], [false, 0]);
    assert.deepEqual(plateItem.templates, [{ id: templateId, name: 'Lunch', archivedAt: null, portions: 2 }]);
    const bookedItem = await app.call('menuItems:get', { id: booked });
    assert.deepEqual([bookedItem.canDelete, bookedItem.bookingCount, bookedItem.templates], [false, 1, []]);

    assert.match((await app.refuses('menuItems:remove', { id: booked }, 'INVALID_STATE')).message, /bookings/);
    await app.call('costing:setTemplateArchived', { id: templateId, archived: true });
    assert.match((await app.refuses('menuItems:remove', { id: onPlate }, 'INVALID_STATE')).message, /saved plate/);

    assert.equal((await app.call('menuItems:get', { id: unused })).canDelete, true);
    await app.call('menuItems:remove', { id: unused });
    assert.equal(app.lastAudit().action, 'menu_item.deleted');
    await app.refuses('menuItems:get', { id: unused }, 'NOT_FOUND');
    app.reconcile();
  });

  test('F-05: changing the menu never touches a booking', async (t) => {
    const app = createTestApp(t);
    const id = await make.food(app, { nameEn: 'Dhal', nameSi: 'පරිප්පු' });
    make.booking(app, await app.call('menuItems:get', { id }));
    const before = rowsOf(app, 'bookings', 'booking_menus', 'booking_menu_items');
    assert.match(before, /"unit_price_cents":10000,"unit_cost_cents":6000/);
    await edit(app, id, { nameEn: 'Dhal special', nameSi: '', sellingPriceCents: 99_000, costCents: null });
    await app.call('menuItems:setArchived', { id, archived: true });
    assert.equal(rowsOf(app, 'bookings', 'booking_menus', 'booking_menu_items'), before);
    app.reconcile();
  });

  test('gives a booking the records it copies from', async (t) => {
    const app = createTestApp(t);
    const [first, second] = [await make.food(app, { code: 'X-1', nameEn: 'Rice', costCents: null }), await make.food(app)];
    await app.call('menuItems:setArchived', { id: second, archived: true });
    const records = app.services.menuItems.requireForBooking([first, second, first]);
    assert.deepEqual([...records.keys()], [first, second]);
    const { code, nameEn, nameSi, sellingPriceCents, costCents, archivedAt } = records.get(first);
    assert.deepEqual([code, nameEn, nameSi, sellingPriceCents, costCents, archivedAt], ['X-1', 'Rice', '', 10_000, null, null]);
    assert.notEqual(records.get(second).archivedAt, null);
    assert.throws(() => app.services.menuItems.requireForBooking([first, 999]), { code: 'NOT_FOUND' });
  });
});

describe('plate calculator (Q31)', () => {
  const calculate = (app, items, details) => app.call('costing:calculate', { servings: 150, agreedPriceCents: null, items, ...details });

  test('worked example: 150 plates, to the cent', async (t) => {
    const app = createTestApp(t);
    const { lines, ...figures } = await calculate(app, await make.plate(app));
    assert.deepEqual(figures, {
      servings: 150,
      agreedPriceCents: null,
      calculatedPriceCents: 55_000,
      platePriceCents: 55_000,
      plateCostCents: 27_850,
      plateProfitCents: 27_150,
      revenueCents: 8_250_000,
      costCents: 4_177_500,
      profitCents: 4_072_500,
      marginPercent: 49.36,
      markupPercent: 97.49,
      missingCosts: 0,
      costsComplete: true,
    });
    assert.deepEqual(lines.map((line) => [line.nameEn, line.portions, line.linePriceCents, line.lineCostCents]), [
      ['Rice', 1, 12_000, 5_500], ['Chicken curry', 1, 28_000, 16_500], ['Dhal', 1, 8_000, 3_000], ['Salad', 1, 7_000, 2_850],
    ]);
  });

  test('the same plate for 120 gives the figures of the costing skill', async (t) => {
    const app = createTestApp(t);
    const result = await calculate(app, await make.plate(app), { servings: 120 });
    assert.deepEqual([result.revenueCents, result.costCents, result.profitCents], [6_600_000, 3_342_000, 3_258_000]);
    assert.deepEqual([result.marginPercent, result.markupPercent], [49.36, 97.49]);
  });

  test('portions count in the line and in the plate', async (t) => {
    const app = createTestApp(t);
    const [rice, chicken] = await make.plate(app);
    const result = await calculate(app, [{ ...rice, portions: 2 }, chicken], { servings: 10 });
    const [line] = result.lines;
    assert.deepEqual([line.unitPriceCents, line.unitCostCents, line.linePriceCents, line.lineCostCents], [12_000, 5_500, 24_000, 11_000]);
    assert.deepEqual([result.platePriceCents, result.plateCostCents, result.revenueCents], [52_000, 27_500, 520_000]);
  });

  test('PC-07: an agreed price replaces the sum', async (t) => {
    const app = createTestApp(t);
    const items = await make.plate(app);
    const result = await calculate(app, items, { agreedPriceCents: 50_000 });
    assert.deepEqual([result.calculatedPriceCents, result.platePriceCents], [55_000, 50_000]);
    assert.deepEqual([result.revenueCents, result.costCents, result.profitCents], [7_500_000, 4_177_500, 3_322_500]);
    assert.equal(result.marginPercent, 44.3);
    const loss = await calculate(app, items, { agreedPriceCents: 20_000 });
    assert.deepEqual([loss.plateProfitCents, loss.profitCents, loss.marginPercent], [-7_850, -1_177_500, -39.25]);
  });

  test('PC-08: counts the items without a cost and gives no profit', async (t) => {
    const app = createTestApp(t);
    const items = [...await make.plate(app), { menuItemId: await make.food(app, { costCents: null }), portions: 1 }];
    const result = await calculate(app, items);
    assert.deepEqual([result.missingCosts, result.costsComplete, result.revenueCents], [1, false, 9_750_000]);
    assert.deepEqual([result.profitCents, result.plateProfitCents, result.marginPercent, result.markupPercent], [null, null, null, null]);
    assert.deepEqual([result.lines[4].unitCostCents, result.lines[4].lineCostCents], [null, null]);
  });

  test('refuses an item that is repeated, archived or unknown, and names the row', async (t) => {
    const app = createTestApp(t);
    const items = await make.plate(app);
    const refusal = (rows) => app.refuses('costing:calculate', { servings: 1, agreedPriceCents: null, items: rows }, 'VALIDATION');
    const twice = await refusal([...items, items[1]]);
    assert.match(twice.message, /Chicken curry is on this plate twice/);
    assert.deepEqual(twice.details.fields, { 'items.4.menuItemId': 'Already on this plate' });
    const unknown = await refusal([items[0], { menuItemId: 999, portions: 1 }]);
    assert.deepEqual(unknown.details.fields, { 'items.1.menuItemId': 'Could not be found' });
    await app.call('menuItems:setArchived', { id: items[2].menuItemId, archived: true });
    const archived = await refusal(items);
    assert.match(archived.message, /Dhal is archived/);
    assert.deepEqual(archived.details.fields, { 'items.2.menuItemId': 'This food item is archived' });
  });

  test('refuses what is not a plate', async (t) => {
    const app = createTestApp(t);
    const [rice] = await make.plate(app);
    for (const bad of [
      { servings: 0 }, { servings: 1.5 }, { agreedPriceCents: -1 }, { agreedPriceCents: 0.5 }, { agreedPriceCents: undefined },
      { items: [] }, { items: [{ ...rice, portions: 0 }] }, { items: [{ ...rice, portions: 0.5 }] },
      { items: [{ ...rice, unitPriceCents: 1 }] }, { items: Array.from({ length: 201 }, () => rice) },
    ]) await app.refuses('costing:calculate', { servings: 1, agreedPriceCents: null, items: [rice], ...bad }, 'VALIDATION');
  });

  test('a total that is too large is explained, not logged as a defect', async (t) => {
    const app = createTestApp(t);
    const menuItemId = await make.food(app, { sellingPriceCents: 100_000_000_000 });
    const plate = { servings: 150, agreedPriceCents: null, items: [{ menuItemId, portions: 1 }] };
    assert.match((await app.refuses('costing:calculate', plate, 'VALIDATION')).message, /too large/);
    await app.refuses('costing:saveTemplate', { requestId: newRequest(), name: 'Lunch', notes: '', ...plate }, 'VALIDATION');
    assert.deepEqual(app.errors, []);
  });

  test('F-10: an estimate is never posted as an expense or anything else', async (t) => {
    const app = createTestApp(t);
    const items = await make.plate(app);
    const before = app.fingerprint();
    await calculate(app, items);
    assert.equal(app.fingerprint(), before, 'a calculation saves nothing');
    await app.call('costing:getTemplate', { id: await make.template(app, { items }) });
    for (const table of ['expenses', 'payments', 'booking_adjustments', 'invoices', 'stock_movements']) {
      assert.equal(app.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, table);
    }
  });
});

describe('saved plates', () => {
  test('keeps the order, and calculates with the prices of today', async (t) => {
    const app = createTestApp(t);
    const items = (await make.plate(app)).toReversed();
    const id = await make.template(app, { name: 'Wedding lunch', servings: 150, items });
    const saved = await app.call('costing:getTemplate', { id });
    assert.deepEqual([saved.name, saved.servings, saved.agreedPriceCents, saved.itemCount], ['Wedding lunch', 150, null, 4]);
    assert.deepEqual(saved.calculation.lines.map((line) => line.nameEn), ['Salad', 'Dhal', 'Chicken curry', 'Rice']);
    assert.deepEqual(saved.calculation, await app.call('costing:calculate', { servings: 150, agreedPriceCents: null, items }));
    assert.equal(saved.calculation.profitCents, 4_072_500);

    await edit(app, items[3].menuItemId, { sellingPriceCents: 13_000, costCents: 6_050 });
    const { calculation, version } = await app.call('costing:getTemplate', { id });
    assert.deepEqual([calculation.platePriceCents, calculation.plateCostCents], [56_000, 28_400]);
    assert.deepEqual([calculation.revenueCents, calculation.costCents, calculation.profitCents], [8_400_000, 4_260_000, 4_140_000]);
    assert.equal(version, saved.version, 'the plate itself did not change');
  });

  test('PC-07: an agreed price stays when item prices change', async (t) => {
    const app = createTestApp(t);
    const items = await make.plate(app);
    const id = await make.template(app, { agreedPriceCents: 50_000, items });
    await edit(app, items[0].menuItemId, { sellingPriceCents: 13_000 });
    const { calculation } = await app.call('costing:getTemplate', { id });
    assert.deepEqual([calculation.calculatedPriceCents, calculation.platePriceCents], [56_000, 50_000]);
  });

  test('changes the lines, and refuses an edit made on old information', async (t) => {
    const app = createTestApp(t);
    const [rice, chicken, dhal] = await make.plate(app);
    const id = await make.template(app, { items: [rice, chicken] });
    const input = {
      id, version: 1, name: 'Vegetarian plate', servings: 80, agreedPriceCents: 25_000, notes: 'No meat',
      items: [dhal, { ...rice, portions: 2 }],
    };
    await app.call('costing:updateTemplate', input);
    const audit = app.lastAudit();
    assert.equal(audit.action, 'menu_template.updated');
    assert.equal(JSON.parse(audit.before_json).name, 'Lunch plate');
    assert.deepEqual(JSON.parse(audit.after_json).items.map((item) => item.portions), [1, 2]);
    const changed = await app.call('costing:getTemplate', { id });
    assert.deepEqual([changed.name, changed.servings, changed.agreedPriceCents, changed.notes, changed.version],
      ['Vegetarian plate', 80, 25_000, 'No meat', 2]);
    assert.deepEqual(changed.calculation.lines.map((line) => [line.nameEn, line.portions]), [['Dhal', 1], ['Rice', 2]]);

    await app.refuses('costing:updateTemplate', input, 'STALE_VERSION');
    await app.refuses('costing:updateTemplate', { ...input, version: 2, items: [dhal, dhal] }, 'VALIDATION');
    await app.refuses('costing:updateTemplate', { ...input, id: 999 }, 'NOT_FOUND');
    const { notes: _notes, ...incomplete } = input;
    await app.refuses('costing:updateTemplate', { ...incomplete, version: 2 }, 'VALIDATION');
    app.reconcile();
  });

  test('the same request twice saves one plate', async (t) => {
    const app = createTestApp(t);
    const input = {
      requestId: newRequest(), name: 'Lunch', servings: 10, agreedPriceCents: null, notes: '', items: await make.plate(app),
    };
    const first = await app.call('costing:saveTemplate', input);
    app.restart();
    assert.deepEqual(await app.call('costing:saveTemplate', input), first);
    assert.equal((await app.call('costing:listTemplates', {})).length, 1);
    await app.refuses('costing:saveTemplate', { ...input, name: 'Dinner' }, 'REQUEST_REUSED');
  });

  test('an item archived later is marked, and must be replaced when the plate is changed', async (t) => {
    const app = createTestApp(t);
    const items = await make.plate(app);
    const id = await make.template(app, { items });
    await app.call('menuItems:setArchived', { id: items[3].menuItemId, archived: true });
    const [listed] = await app.call('costing:listTemplates', {});
    assert.deepEqual([listed.itemCount, listed.archivedItemCount], [4, 1]);
    const { calculation } = await app.call('costing:getTemplate', { id });
    assert.deepEqual(calculation.lines.map((line) => line.archivedAt !== null), [false, false, false, true]);
    assert.equal(calculation.platePriceCents, 55_000);

    const details = { name: 'Lunch', servings: 100, agreedPriceCents: null, notes: '', items };
    await app.refuses('costing:saveTemplate', { requestId: newRequest(), ...details }, 'VALIDATION');
    await app.refuses('costing:updateTemplate', { id, version: 1, ...details }, 'VALIDATION');
    await app.call('costing:updateTemplate', { id, version: 1, ...details, items: items.slice(0, 3) });
    assert.equal((await app.call('costing:getTemplate', { id })).calculation.platePriceCents, 48_000);
  });

  test('archives and restores a plate', async (t) => {
    const app = createTestApp(t);
    const items = await make.plate(app);
    const [lunch, dinner] = [await make.template(app, { name: 'Lunch', items }), await make.template(app, { name: 'dinner', items })];
    const listed = async (input) => (await app.call('costing:listTemplates', input)).map((template) => template.id);
    assert.deepEqual(await listed({}), [dinner, lunch]);
    await app.call('costing:setTemplateArchived', { id: dinner, archived: true });
    assert.equal(app.lastAudit().action, 'menu_template.archived');
    assert.deepEqual(await listed({}), [lunch]);
    assert.deepEqual(await listed({ includeArchived: true }), [lunch, dinner]);
    await app.call('costing:setTemplateArchived', { id: dinner, archived: false });
    assert.deepEqual(await listed({}), [dinner, lunch]);
    await app.refuses('costing:setTemplateArchived', { id: 999, archived: true }, 'NOT_FOUND');
  });
});
