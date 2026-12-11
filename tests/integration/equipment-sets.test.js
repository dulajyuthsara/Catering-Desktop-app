import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

/**
 * Equipment sets (ADR 0011, PC-32). Synthetic records only. A set is a list of rental items
 * with a price the owner types. Stock, trips and losses stay on the items; only the price
 * moves to the set line.
 */
const DAY = '2026-12-10';

async function start(t) {
  const app = createTestApp(t, { today: DAY });
  const chairs = await make.item(app, { openingQuantity: 100, rentalPriceCents: 2_500, nameEn: 'Chair', nameSi: 'පුටුව' });
  const tables = await make.item(app, { openingQuantity: 20, rentalPriceCents: 15_000, nameEn: 'Buffet table' });
  const customerId = await make.customer(app);
  return { app, chairs, tables, customerId };
}

const setInput = (details) => ({ requestId: newRequest(), nameEn: 'Set 1', nameSi: '', priceCents: 40_000, notes: '', items: [], ...details });
const makeSet = async (app, details) => (await app.call('equipmentSets:create', setInput(details))).id;
const get = (app, id) => app.call('bookings:get', { id });
const setLine = (setId, quantity, unitPriceCents = null) => ({ setId, quantity, unitPriceCents });

/** What the editor sends back for a stored booking: single units and sets, apart. */
async function contentOf(app, id, changes = {}) {
  const booking = await get(app, id);
  return make.bookingInput({
    ...Object.fromEntries(Object.keys(make.bookingInput()).filter((key) => key in booking).map((key) => [key, booking[key]])),
    rentals: booking.rentals.filter((line) => line.quantity > line.setQty)
      .map(({ itemId, quantity, setQty, unitPriceCents }) => ({ itemId, quantity: quantity - setQty, unitPriceCents })),
    sets: booking.sets.map(({ setId, quantity, unitPriceCents }) => ({ setId, quantity, unitPriceCents })),
    ...changes,
  });
}

const amendInput = async (app, id, changes) => ({ id, version: (await get(app, id)).version, override: null, ...await contentOf(app, id, changes) });

const draftWith = (app, customerId, details) => make.draft(app, {
  customerId, eventDate: DAY, rentalStart: DAY, rentalEnd: DAY, ...details,
});

describe('the set catalogue', () => {
  test('a set has a name, the owner\'s price and its items, and is listed with what the items would cost singly', async (t) => {
    const { app, chairs, tables } = await start(t);
    const id = await makeSet(app, { nameEn: 'Set 1', nameSi: 'කට්ටලය 1', priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }, { itemId: tables, quantity: 2 }] });
    assert.equal(app.lastAudit().action, 'equipment_set.created');
    const [listed] = await app.call('equipmentSets:list', {});
    assert.deepEqual(
      [listed.id, listed.nameEn, listed.priceCents, listed.itemCount, listed.unitCount, listed.itemsPriceCents],
      [id, 'Set 1', 40_000, 2, 12, 10 * 2_500 + 2 * 15_000],
    );
    assert.deepEqual((await app.call('equipmentSets:get', { id })).items.map((item) => [item.itemId, item.quantity]), [[chairs, 10], [tables, 2]]);
    app.reconcile();
  });

  test('refuses a second set with the same name, an item twice, an archived item, no items and a negative price', async (t) => {
    const { app, chairs, tables } = await start(t);
    await makeSet(app, { nameEn: 'Set 1', items: [{ itemId: chairs, quantity: 10 }] });
    const named = await app.refuses('equipmentSets:create', setInput({ nameEn: 'set 1', items: [{ itemId: tables, quantity: 1 }] }), 'VALIDATION');
    assert.match(named.details.fields.nameEn, /Already used/);
    const twice = await app.refuses('equipmentSets:create', setInput({ nameEn: 'Set 2', items: [{ itemId: chairs, quantity: 1 }, { itemId: chairs, quantity: 2 }] }), 'VALIDATION');
    assert.match(twice.details.fields['items.1.itemId'], /Already in this set/);
    await app.call('items:setArchived', { id: tables, archived: true });
    const archived = await app.refuses('equipmentSets:create', setInput({ nameEn: 'Set 3', items: [{ itemId: tables, quantity: 1 }] }), 'VALIDATION');
    assert.match(archived.details.fields['items.0.itemId'], /archived/);
    await app.refuses('equipmentSets:create', setInput({ nameEn: 'Set 4', items: [] }), 'VALIDATION');
    await app.refuses('equipmentSets:create', setInput({ nameEn: 'Set 5', priceCents: -1, items: [{ itemId: chairs, quantity: 1 }] }), 'VALIDATION');
  });

  test('an unused item that is in a set can be archived but not deleted', async (t) => {
    const { app } = await start(t);
    const fresh = await make.item(app, { openingQuantity: 0 });
    assert.equal((await app.call('items:get', { id: fresh })).canDelete, true);
    await makeSet(app, { items: [{ itemId: fresh, quantity: 1 }] });
    assert.equal((await app.call('items:get', { id: fresh })).canDelete, false);
    const refused = await app.refuses('items:remove', { id: fresh }, 'INVALID_STATE');
    assert.match(refused.message, /equipment set/);
  });

  test('changes need the version that was read, and an archived set leaves the picker but stays listed as archived', async (t) => {
    const { app, chairs, tables } = await start(t);
    const id = await makeSet(app, { items: [{ itemId: chairs, quantity: 10 }] });
    const { version } = await app.call('equipmentSets:get', { id });
    const change = { id, version, nameEn: 'Set 1', nameSi: '', priceCents: 45_000, notes: 'Price from January', items: [{ itemId: chairs, quantity: 10 }, { itemId: tables, quantity: 1 }] };
    await app.call('equipmentSets:update', change);
    assert.equal(app.lastAudit().action, 'equipment_set.updated');
    await app.refuses('equipmentSets:update', change, 'STALE_VERSION');
    assert.equal((await app.call('equipmentSets:get', { id })).priceCents, 45_000);

    await app.call('equipmentSets:setArchived', { id, archived: true });
    assert.deepEqual(await app.call('equipmentSets:pick', {}), []);
    assert.deepEqual((await app.call('equipmentSets:list', { status: 'archived' })).map((set) => set.id), [id]);
    await app.call('equipmentSets:setArchived', { id, archived: false });
    assert.equal(app.lastAudit().action, 'equipment_set.restored');
    assert.deepEqual((await app.call('equipmentSets:pick', {})).map((set) => set.id), [id]);
  });
});

describe('a booking with sets', () => {
  test('the set units join the item lines for stock, and only the single units are charged at the item price', async (t) => {
    const { app, chairs, tables, customerId } = await start(t);
    const set = await makeSet(app, { priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }, { itemId: tables, quantity: 2 }] });
    const quote = await app.call('bookings:quote', make.bookingInput({
      customerId, rentalStart: DAY, rentalEnd: DAY, rentals: [make.rental(chairs, 5)], sets: [setLine(set, 2)],
    }));
    assert.deepEqual(quote.rentals.map((line) => [line.itemId, line.quantity, line.setQty]), [[chairs, 25, 20], [tables, 4, 4]]);
    assert.equal(quote.pricing.rentalTotalCents, 5 * 2_500 + 2 * 40_000);
    assert.deepEqual(quote.stock.items.map((item) => [item.itemId, item.requestedQty]).sort(), [[chairs, 25], [tables, 4]].sort());

    const draft = await draftWith(app, customerId, { rentals: [make.rental(chairs, 5)], sets: [setLine(set, 2)] });
    const saved = await get(app, draft.id);
    assert.deepEqual([saved.rentalTotalCents, saved.contractTotalCents], [92_500, 92_500]);
    assert.deepEqual(saved.sets.map((line) => [line.setId, line.nameEn, line.quantity, line.unitPriceCents, line.lineCents]), [[set, 'Set 1', 2, 40_000, 80_000]]);
    assert.deepEqual(saved.sets[0].items.map((item) => [item.itemId, item.nameEn, item.quantity]), [[chairs, 'Chair', 10], [tables, 'Buffet table', 2]]);
    app.reconcile();

    await app.call('bookings:confirm', { id: draft.id, version: saved.version, override: null });
    // Trips are per item: all 25 chairs go out on one line.
    await make.dispatch(app, draft.id, [[chairs, 25], [tables, 4]]);
    assert.deepEqual(app.stock(chairs), { onHand: 75, damaged: 0, out: 25, owned: 100 });
    app.reconcile();
  });

  test('the invoice shows a set as one line with its name only (PC-32), and the item line only for the single units', async (t) => {
    const { app, chairs, tables, customerId } = await start(t);
    const set = await makeSet(app, { nameEn: 'Buffet set', priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }, { itemId: tables, quantity: 2 }] });
    const draft = await draftWith(app, customerId, { rentals: [make.rental(chairs, 5)], sets: [setLine(set, 2)] });
    await app.call('bookings:confirm', { id: draft.id, version: draft.version, override: null });
    const { snapshot } = await app.call('invoices:preview', { bookingId: draft.id });
    assert.deepEqual(snapshot.lines.map((line) => [line.description, line.quantity, line.unitCents, line.amountCents]), [
      ['Buffet set', 2, 40_000, 80_000],
      ['Chair', 5, 2_500, 12_500],
    ]);
    assert.equal(snapshot.lines[0].details, undefined, 'the client wants the set name only');
    assert.equal(snapshot.totalCents, 92_500);
  });

  test('F-05: changing or archiving the set in the catalogue changes no booking that has it', async (t) => {
    const { app, chairs, tables, customerId } = await start(t);
    const set = await makeSet(app, { priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }] });
    const draft = await draftWith(app, customerId, { sets: [setLine(set, 1)] });
    const { version } = await app.call('equipmentSets:get', { id: set });
    await app.call('equipmentSets:update', {
      id: set, version, nameEn: 'Set 1 new', nameSi: '', priceCents: 55_000, notes: '', items: [{ itemId: chairs, quantity: 12 }, { itemId: tables, quantity: 1 }],
    });
    await app.call('equipmentSets:setArchived', { id: set, archived: true });

    const booking = await get(app, draft.id);
    assert.deepEqual([booking.sets[0].nameEn, booking.sets[0].unitPriceCents, booking.rentalTotalCents], ['Set 1', 40_000, 40_000]);
    assert.deepEqual(booking.sets[0].items.map((item) => [item.itemId, item.quantity]), [[chairs, 10]]);
    // Its contents changed, so the new price is for other contents: not offered as a price change.
    assert.equal(booking.changedPrices, 0);
    // Saving the draft again keeps its copy, although the set is archived now.
    await app.call('bookings:updateDraft', { id: draft.id, version: booking.version, ...await contentOf(app, draft.id, { venue: 'Hall' }) });
    const again = await get(app, draft.id);
    assert.deepEqual([again.venue, again.sets[0].unitPriceCents, again.rentals.map((line) => [line.itemId, line.quantity])], ['Hall', 40_000, [[chairs, 10]]]);

    // Taking the current prices never puts the price of the new contents on the old ones (review P10-R1 High).
    await app.call('bookings:refreshPrices', { id: draft.id, version: again.version });
    const refreshed = await get(app, draft.id);
    assert.deepEqual([refreshed.sets[0].unitPriceCents, refreshed.rentalTotalCents], [40_000, 40_000]);
    assert.deepEqual(refreshed.rentals.map((line) => [line.itemId, line.quantity]), [[chairs, 10]]);
    app.reconcile();
  });

  test('a draft takes a set\'s new price when only the price changed', async (t) => {
    const { app, chairs, customerId } = await start(t);
    const set = await makeSet(app, { priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }] });
    const draft = await draftWith(app, customerId, { sets: [setLine(set, 2)] });
    const { version } = await app.call('equipmentSets:get', { id: set });
    await app.call('equipmentSets:update', { id: set, version, nameEn: 'Set 1', nameSi: '', priceCents: 45_000, notes: '', items: [{ itemId: chairs, quantity: 10 }] });
    const booking = await get(app, draft.id);
    assert.equal(booking.changedPrices, 1);
    await app.call('bookings:refreshPrices', { id: draft.id, version: booking.version });
    const refreshed = await get(app, draft.id);
    assert.deepEqual([refreshed.sets[0].unitPriceCents, refreshed.sets[0].cataloguePriceCents, refreshed.rentalTotalCents, refreshed.changedPrices], [45_000, 45_000, 90_000, 0]);
    app.reconcile();
  });

  test('units added singly to an item that came only from a set take the current price, after confirmation too', async (t) => {
    const { app, chairs, customerId } = await start(t);
    const set = await makeSet(app, { priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }] });
    const draft = await draftWith(app, customerId, { sets: [setLine(set, 1)] });
    await app.call('bookings:confirm', { id: draft.id, version: draft.version, override: null });
    const item = await app.call('items:get', { id: chairs });
    await app.call('items:update', {
      id: chairs, version: item.version, code: item.code, nameEn: item.nameEn, nameSi: item.nameSi, categoryId: item.categoryId, description: '',
      rentalPriceCents: 3_000, replacementPriceCents: item.replacementPriceCents, lowStockThreshold: null,
    });
    await app.call('bookings:amend', await amendInput(app, draft.id, { rentals: [make.rental(chairs, 5)] }));
    const amended = await get(app, draft.id);
    assert.deepEqual([amended.rentals[0].quantity, amended.rentals[0].setQty, amended.rentals[0].unitPriceCents, amended.rentalTotalCents], [15, 10, 3_000, 55_000]);
    // Once agreed, that price stays like any other.
    const priced = await app.refuses('bookings:amend', await amendInput(app, draft.id, { rentals: [make.rental(chairs, 5, 2_000)] }), 'VALIDATION');
    assert.match(priced.details.fields['rentals.0.unitPriceCents'], /agreed price stays/);
    app.reconcile();
  });

  test('more sets after confirmation are checked for stock, and a set whose units were sent cannot be taken off', async (t) => {
    const { app, chairs, tables, customerId } = await start(t);
    const set = await makeSet(app, { items: [{ itemId: chairs, quantity: 5 }, { itemId: tables, quantity: 2 }] });
    const draft = await draftWith(app, customerId, { sets: [setLine(set, 5)] });
    await app.call('bookings:confirm', { id: draft.id, version: draft.version, override: null });
    const short = await app.refuses('bookings:amend', await amendInput(app, draft.id, { sets: [setLine(set, 11)] }), 'STOCK_SHORTAGE');
    assert.deepEqual(short.details.items.map((item) => [item.itemId, item.shortQty]), [[tables, 2]]);

    await make.dispatch(app, draft.id, [[chairs, 25], [tables, 10]]);
    const removed = await app.refuses('bookings:amend', await amendInput(app, draft.id, { sets: [], rentals: [make.rental(chairs, 25)] }), 'VALIDATION');
    assert.match(removed.message, /attention/);
    assert.deepEqual((await get(app, draft.id)).sets.map((line) => line.quantity), [5]);
    app.reconcile();
  });

  test('an invoice with a set and a discount adds up to the agreed price', async (t) => {
    const { app, chairs, customerId } = await start(t);
    const set = await makeSet(app, { priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }] });
    const draft = await draftWith(app, customerId, { rentals: [make.rental(chairs, 2)], sets: [setLine(set, 2)], discountCents: 5_000, discountReason: 'Regular customer' });
    await app.call('bookings:confirm', { id: draft.id, version: draft.version, override: null });
    const { snapshot } = await app.call('invoices:preview', { bookingId: draft.id });
    const booking = await get(app, draft.id);
    assert.deepEqual(snapshot.lines.map((line) => line.amountCents), [80_000, 5_000, -5_000]);
    assert.deepEqual([snapshot.totalCents, booking.contractTotalCents], [80_000, 80_000]);
  });

  test('an archived set cannot be added, nor one set twice, and a set price typed by staff is kept', async (t) => {
    const { app, chairs, customerId } = await start(t);
    const set = await makeSet(app, { priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }] });
    const twice = await app.refuses('bookings:saveDraft', { requestId: newRequest(), ...make.bookingInput({
      customerId, rentalStart: DAY, rentalEnd: DAY, sets: [setLine(set, 1), setLine(set, 1)],
    }) }, 'VALIDATION');
    assert.match(twice.details.fields['sets.1.setId'], /twice/);

    const draft = await draftWith(app, customerId, { sets: [setLine(set, 2, 35_000)] });
    const saved = await get(app, draft.id);
    assert.deepEqual([saved.sets[0].unitPriceCents, saved.sets[0].cataloguePriceCents, saved.rentalTotalCents], [35_000, 40_000, 70_000]);

    await app.call('equipmentSets:setArchived', { id: set, archived: true });
    const archived = await app.refuses('bookings:saveDraft', { requestId: newRequest(), ...make.bookingInput({
      customerId, rentalStart: DAY, rentalEnd: DAY, sets: [setLine(set, 1)],
    }) }, 'VALIDATION');
    assert.match(archived.details.fields['sets.0.setId'], /archived/);
  });

  test('stock is checked for the units in sets, and a shortage stops confirmation', async (t) => {
    const { app, chairs, tables, customerId } = await start(t);
    const set = await makeSet(app, { items: [{ itemId: chairs, quantity: 5 }, { itemId: tables, quantity: 2 }] });
    const draft = await draftWith(app, customerId, { sets: [setLine(set, 11)] });
    const refused = await app.refuses('bookings:confirm', { id: draft.id, version: draft.version, override: null }, 'STOCK_SHORTAGE');
    assert.deepEqual(refused.details.items.map((item) => [item.itemId, item.requestedQty, item.shortQty]), [[tables, 22, 2]]);
  });

  test('after confirmation the set price stays, the number of sets may change, and units already sent cannot be dropped', async (t) => {
    const { app, chairs, tables, customerId } = await start(t);
    const set = await makeSet(app, { priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }, { itemId: tables, quantity: 2 }] });
    const draft = await draftWith(app, customerId, { sets: [setLine(set, 2)] });
    await app.call('bookings:confirm', { id: draft.id, version: draft.version, override: null });

    const priced = await app.refuses('bookings:amend', await amendInput(app, draft.id, { sets: [setLine(set, 2, 30_000)] }), 'VALIDATION');
    assert.match(priced.details.fields['sets.0.unitPriceCents'], /agreed price stays/);

    await app.call('bookings:amend', await amendInput(app, draft.id, { sets: [setLine(set, 3)] }));
    const amended = await get(app, draft.id);
    assert.deepEqual([amended.rentalTotalCents, amended.rentals.map((line) => [line.itemId, line.quantity, line.setQty])],
      [120_000, [[chairs, 30, 30], [tables, 6, 6]]]);
    assert.match(app.lastAudit().summary, /Set 1 sets: 2 → 3/);
    app.reconcile();

    await make.dispatch(app, draft.id, [[chairs, 30], [tables, 6]]);
    const fewer = await app.refuses('bookings:amend', await amendInput(app, draft.id, { sets: [setLine(set, 2)] }), 'VALIDATION');
    assert.match(fewer.details.fields['sets.0.quantity'], /already sent out/);
  });

  test('a set and the same item booked singly share one line, and taking the set off leaves the single units', async (t) => {
    const { app, chairs, tables, customerId } = await start(t);
    const set = await makeSet(app, { priceCents: 40_000, items: [{ itemId: chairs, quantity: 10 }, { itemId: tables, quantity: 2 }] });
    const draft = await draftWith(app, customerId, { rentals: [make.rental(chairs, 4)], sets: [setLine(set, 1)] });
    const booking = await get(app, draft.id);
    await app.call('bookings:updateDraft', { id: draft.id, version: booking.version, ...await contentOf(app, draft.id, { sets: [] }) });
    const after = await get(app, draft.id);
    assert.deepEqual([after.sets, after.rentals.map((line) => [line.itemId, line.quantity, line.setQty]), after.rentalTotalCents], [[], [[chairs, 4, 0]], 10_000]);
    assert.match(app.lastAudit().after_json, /Set 1: removed 1 set/);
    app.reconcile();
  });
});
