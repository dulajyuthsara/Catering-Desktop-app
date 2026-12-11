import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const get = (app, id) => app.call('bookings:get', { id });
const confirm = (app, draft, override = null) => app.call('bookings:confirm', { id: draft.id, version: draft.version, override });

/** The editor's content for a stored booking, as the interface would send it back. */
async function contentOf(app, id, changes = {}) {
  const booking = await get(app, id);
  return make.bookingInput({
    ...Object.fromEntries(Object.keys(make.bookingInput()).filter((key) => key in booking).map((key) => [key, booking[key]])),
    // Units booked singly, and the sets that bring the rest (ADR 0011).
    rentals: booking.rentals.filter((line) => line.quantity > line.setQty)
      .map(({ itemId, quantity, setQty, unitPriceCents }) => ({ itemId, quantity: quantity - setQty, unitPriceCents })),
    sets: booking.sets.map(({ setId, quantity, unitPriceCents }) => ({ setId, quantity, unitPriceCents })),
    menus: booking.menus.map((menu) => ({
      name: menu.name, servings: menu.servings, notes: menu.notes,
      agreedPriceCents: menu.agreedPriceCents === menu.calculatedPriceCents ? null : menu.agreedPriceCents,
      items: menu.items.map(({ menuItemId, portions }) => ({ menuItemId, portions })),
    })),
    extras: booking.extras.map(({ description, amountCents }) => ({ description, amountCents })),
    ...changes,
  });
}

async function amendInput(app, id, changes = {}, override = null) {
  const { version } = await get(app, id);
  return { id, version, override, ...await contentOf(app, id, changes) };
}
const amend = async (app, ...args) => app.call('bookings:amend', await amendInput(app, ...args));

async function cancelInput(app, id, details = {}) {
  const { version } = await get(app, id);
  return { requestId: newRequest(), id, version, reason: 'Customer asked', ...details };
}
const cancel = async (app, ...args) => app.call('bookings:cancel', await cancelInput(app, ...args));

const prepare = async (app, id, stage, reason = '') => app.call('bookings:setPreparation', {
  id, version: (await get(app, id)).version, stage, reason,
});

const freeOn = async (app, itemId, from, to = from) => (
  await app.call('items:pick', { search: '', from, to })).find((item) => item.id === itemId).availableQty;

describe('drafts (I-03)', () => {
  test('a draft reserves nothing and may be incomplete', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100 });
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 90)], requiredTime: null });
    assert.equal(draft.status, 'draft');
    assert.equal(await freeOn(app, itemId, '2026-12-10'), 100);
    const error = await app.refuses('bookings:confirm', { id: draft.id, version: draft.version, override: null }, 'VALIDATION');
    assert.deepEqual(Object.keys(error.details.fields).sort(), ['rentalStart', 'requiredTime']);
  });

  test('a customer, an event name and a date are always needed', async (t) => {
    const app = createTestApp(t);
    const error = await app.refuses('bookings:saveDraft',
      { requestId: newRequest(), ...make.bookingInput({ eventName: '', eventDate: null }) }, 'VALIDATION');
    assert.deepEqual(Object.keys(error.details.fields).sort(), ['customerId', 'eventDate', 'eventName']);
  });

  test('a double click saves one draft', async (t) => {
    const app = createTestApp(t);
    const input = { requestId: newRequest(), ...make.bookingInput({ customerId: await make.customer(app) }) };
    const first = await app.call('bookings:saveDraft', input);
    app.restart();
    assert.deepEqual(await app.call('bookings:saveDraft', input), first);
    assert.equal((await app.call('bookings:list', {})).total, 1);
  });

  test('wrong dates and repeated items are explained beside their field', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app);
    const customerId = await make.customer(app);
    const save = (changes) => ({ requestId: newRequest(), ...make.bookingInput({ customerId, ...changes }) });
    const cases = [
      ['rentalEnd', { rentalStart: '2026-12-10', rentalEnd: '2026-12-09' }],
      ['rentalEnd', { rentalStart: '2026-12-10' }],
      ['dispatchDate', { rentalStart: '2026-12-10', rentalEnd: '2026-12-11', dispatchDate: '2026-12-11' }],
      ['returnDate', { rentalStart: '2026-12-10', rentalEnd: '2026-12-11', returnDate: '2026-12-10' }],
      ['rentals.1.itemId', { rentals: [make.rental(itemId, 1), make.rental(itemId, 2)] }],
    ];
    for (const [field, changes] of cases) {
      const error = await app.refuses('bookings:saveDraft', save(changes), 'VALIDATION');
      assert.deepEqual(Object.keys(error.details.fields), [field]);
    }
  });

  test('an outdated editor cannot overwrite a newer save', async (t) => {
    const app = createTestApp(t);
    const draft = await make.draft(app);
    const input = { id: draft.id, version: draft.version, ...await contentOf(app, draft.id, { venue: 'Town hall' }) };
    await app.call('bookings:updateDraft', input);
    await app.refuses('bookings:updateDraft', { ...input, venue: 'Old form' }, 'STALE_VERSION');
    assert.equal((await get(app, draft.id)).venue, 'Town hall');
  });

  test('PC-27: a discount comes off the whole price, needs a reason, and cannot be more than the price', async (t) => {
    const app = createTestApp(t);
    const customerId = await make.customer(app);
    const input = (details) => ({ requestId: newRequest(), ...make.bookingInput({ customerId, transportChargeCents: 5_000, ...details }) });
    const noReason = await app.refuses('bookings:saveDraft', input({ discountCents: 1_000 }), 'VALIDATION');
    assert.match(noReason.details.fields.discountReason, /Say why the discount is given/);
    const tooLarge = await app.refuses('bookings:saveDraft', input({ discountCents: 5_001, discountReason: 'Friend' }), 'VALIDATION');
    assert.match(tooLarge.details.fields.discountCents, /larger than the price/);
    await app.refuses('bookings:saveDraft', input({ discountCents: -1, discountReason: 'Friend' }), 'VALIDATION');
    // Discounts need no switch in Settings; there is none (PC-27).
    await app.refuses('settings:updatePreferences', { allowDiscounts: true }, 'VALIDATION');

    const quote = await app.call('bookings:quote', make.bookingInput({ customerId, transportChargeCents: 5_000, discountCents: 1_000, discountReason: 'Regular customer' }));
    assert.deepEqual([quote.pricing.subtotalCents, quote.pricing.discountCents, quote.pricing.contractTotalCents], [5_000, 1_000, 4_000]);
    const draft = await app.call('bookings:saveDraft', input({ discountCents: 1_000, discountReason: 'Regular customer' }));
    const saved = await get(app, draft.id);
    assert.deepEqual([saved.discountCents, saved.discountReason, saved.contractTotalCents], [1_000, 'Regular customer', 4_000]);
    assert.deepEqual(JSON.parse(app.lastAudit().after_json), { totalCents: 4_000, discountCents: 1_000, discountReason: 'Regular customer' });

    await app.call('bookings:updateDraft', { id: draft.id, version: saved.version, ...await contentOf(app, draft.id, { discountCents: 1_500 }) });
    assert.match(JSON.parse(app.lastAudit().after_json).changes.map((change) => change.text).join('; '), /Discount: .*10\.00 → .*15\.00/);
    const none = await get(app, draft.id);
    await app.call('bookings:updateDraft', { id: draft.id, version: none.version, ...await contentOf(app, draft.id, { discountCents: 0, discountReason: 'Left over' }) });
    const cleared = await get(app, draft.id);
    assert.deepEqual([cleared.discountCents, cleared.discountReason, cleared.contractTotalCents], [0, '', 5_000], 'a reason is kept only with a discount');
    app.reconcile();
  });

  test('PC-27: current prices below the discount are refused, and the message says why', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100, rentalPriceCents: 1_000 });
    const draft = await make.draft(app, {
      rentals: [make.rental(itemId, 10)], rentalStart: '2026-12-10', rentalEnd: '2026-12-10', discountCents: 8_000, discountReason: 'Friend',
    });
    const item = await app.call('items:get', { id: itemId });
    const fields = ['code', 'nameEn', 'nameSi', 'categoryId', 'description', 'replacementPriceCents', 'lowStockThreshold'];
    await app.call('items:update', { id: itemId, version: item.version, ...Object.fromEntries(fields.map((key) => [key, item[key]])), rentalPriceCents: 500 });
    const before = app.fingerprint();
    const error = await app.refuses('bookings:refreshPrices', { id: draft.id, version: (await get(app, draft.id)).version }, 'VALIDATION');
    assert.match(error.message, /^The prices were not updated\. The discount is larger than the price of .*50\.00\.$/);
    assert.equal(app.fingerprint(), before);
  });

  test('PC-27: the discount agreed at confirmation stays, like every agreed price', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100, rentalPriceCents: 1_000 });
    const booking = await make.booking(app, { items: [[itemId, 50]], discountCents: 5_000, discountReason: 'Regular customer' });
    const confirmed = await get(app, booking.id);
    assert.deepEqual([confirmed.status, confirmed.discountCents, confirmed.contractTotalCents, confirmed.outstandingCents], ['confirmed', 5_000, 45_000, 45_000]);
    const agreed = JSON.parse(app.lastAudit().after_json);
    assert.deepEqual([app.lastAudit().action, agreed.discountCents, agreed.discountReason], ['booking.confirmed', 5_000, 'Regular customer']);
    const before = app.fingerprint();

    const raised = await app.refuses('bookings:amend', await amendInput(app, booking.id, { discountCents: 10_000 }), 'VALIDATION');
    assert.match(raised.details.fields.discountCents, /agreed at confirmation stays/);
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { discountCents: 0, discountReason: '' }), 'VALIDATION');
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { discountReason: 'Another reason' }), 'VALIDATION');
    const tooFew = await app.refuses('bookings:amend', await amendInput(app, booking.id, { rentals: [make.rental(itemId, 4)] }), 'VALIDATION');
    assert.match(tooFew.details.fields.discountCents, /discount of .*50\.00, the price cannot go below .*cancel the booking and make a new one/,
      'fewer units cannot take the price below the discount, and staff are told what they can do');
    assert.equal(app.fingerprint(), before, 'the refused changes saved nothing');

    await amend(app, booking.id, { venue: 'Lake hall', rentals: [make.rental(itemId, 60)] });
    const after = await get(app, booking.id);
    assert.deepEqual([after.venue, after.discountCents, after.discountReason, after.contractTotalCents], ['Lake hall', 5_000, 'Regular customer', 55_000]);
    app.reconcile();
  });

  test('PC-27: a percentage discount follows the price while a draft, then stays as the amount agreed', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100, rentalPriceCents: 1_234 });
    const customerId = await make.customer(app);
    const input = (details) => ({ requestId: newRequest(), ...make.bookingInput({
      customerId, rentals: [make.rental(itemId, 10)], rentalStart: '2026-12-10', rentalEnd: '2026-12-10', ...details,
    }) });
    const noReason = await app.refuses('bookings:saveDraft', input({ discountBp: 1_000 }), 'VALIDATION');
    assert.match(noReason.details.fields.discountReason, /Say why the discount is given/);
    for (const discountBp of [0, 10_001, 12.5]) await app.refuses('bookings:saveDraft', input({ discountBp, discountReason: 'Friend' }), 'VALIDATION');

    // 10 x 12.34 = 123.40; 12.5% is 15.425, so 15.43 (half up), whatever amount was typed beside it.
    const draft = await app.call('bookings:saveDraft', input({ discountBp: 1_250, discountCents: 1, discountReason: 'Regular customer' }));
    let saved = await get(app, draft.id);
    assert.deepEqual([saved.discountBp, saved.discountCents, saved.contractTotalCents], [1_250, 1_543, 12_340 - 1_543]);
    assert.deepEqual(JSON.parse(app.lastAudit().after_json), { totalCents: 10_797, discountCents: 1_543, discountBp: 1_250, discountReason: 'Regular customer' });

    await app.call('bookings:updateDraft', { id: draft.id, version: saved.version, ...await contentOf(app, draft.id, { rentals: [make.rental(itemId, 20)] }) });
    saved = await get(app, draft.id);
    assert.deepEqual([saved.discountCents, saved.contractTotalCents], [3_085, 24_680 - 3_085], 'the draft discount follows the price');

    await app.call('bookings:confirm', { id: draft.id, version: saved.version, override: null });
    await amend(app, draft.id, { rentals: [make.rental(itemId, 30)] });
    const amended = await get(app, draft.id);
    assert.deepEqual([amended.status, amended.discountBp, amended.discountCents, amended.contractTotalCents], ['confirmed', 1_250, 3_085, 37_020 - 3_085],
      'after confirmation the amount agreed stays');
    const changed = await app.refuses('bookings:amend', await amendInput(app, draft.id, { discountBp: 2_000 }), 'VALIDATION');
    assert.match(changed.details.fields.discountCents, /agreed at confirmation stays/);
    await app.refuses('bookings:amend', await amendInput(app, draft.id, { discountBp: null }), 'VALIDATION');

    const invoice = await app.call('invoices:preview', { bookingId: draft.id });
    assert.equal(invoice.snapshot.lines.find((line) => line.section === 'discount').description, 'Discount',
      'no longer 12.5% of the new price, so the invoice does not say a share');
    app.reconcile();
  });

  test('PC-27: "Use current prices" works a draft percentage out again on the new price', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100, rentalPriceCents: 1_000 });
    const draft = await make.draft(app, {
      rentals: [make.rental(itemId, 10)], rentalStart: '2026-12-10', rentalEnd: '2026-12-10', discountBp: 1_000, discountReason: 'Friend',
    });
    const item = await app.call('items:get', { id: itemId });
    const fields = ['code', 'nameEn', 'nameSi', 'categoryId', 'description', 'replacementPriceCents', 'lowStockThreshold'];
    await app.call('items:update', { id: itemId, version: item.version, ...Object.fromEntries(fields.map((key) => [key, item[key]])), rentalPriceCents: 1_500 });
    await app.call('bookings:refreshPrices', { id: draft.id, version: (await get(app, draft.id)).version });
    const after = await get(app, draft.id);
    assert.deepEqual([after.discountBp, after.discountCents, after.discountReason, after.contractTotalCents], [1_000, 1_500, 'Friend', 13_500]);
  });

  test('PC-27: the invoice names the share while the amount is that share', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100, rentalPriceCents: 1_000 });
    const booking = await make.booking(app, { items: [[itemId, 50]], discountBp: 1_000, discountReason: 'Regular customer' });
    const { snapshot } = await app.call('invoices:preview', { bookingId: booking.id });
    assert.deepEqual(snapshot.lines.map((line) => [line.description, line.amountCents]).at(-1), ['Discount 10%', -5_000]);
    assert.equal(snapshot.totalCents, 45_000);
  });

  test('the live summary saves nothing and equals what is saved', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100, rentalPriceCents: 2_500 });
    const food = await make.menuItem(app, { sellingPriceCents: 25_000 });
    const input = make.bookingInput({
      customerId: await make.customer(app), rentals: [make.rental(itemId, 120)], menus: [make.plate([food], 10)],
      rentalStart: '2026-12-10', rentalEnd: '2026-12-12', transportChargeCents: 350_000,
      extras: [{ description: 'Setup', amountCents: 10_000 }],
    });
    const before = app.fingerprint();
    const quote = await app.call('bookings:quote', input);
    assert.equal(app.fingerprint(), before);
    assert.equal(quote.pricing.contractTotalCents, 300_000 + 250_000 + 350_000 + 10_000);
    assert.deepEqual([quote.stock.status, quote.stock.items[0].shortQty], ['short', 20]);
    const draft = await app.call('bookings:saveDraft', { requestId: newRequest(), ...input });
    assert.equal((await get(app, draft.id)).contractTotalCents, quote.pricing.contractTotalCents);
    app.reconcile();
  });
});

describe('prices (F-02, F-05)', () => {
  test('rent is the same for one day and for ten', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { rentalPriceCents: 2_500 });
    const short = await make.booking(app, { items: [[itemId, 40]], from: '2026-12-10' });
    const long = await make.booking(app, { items: [[itemId, 40]], from: '2026-12-20', to: '2026-12-29' });
    for (const { id } of [short, long]) assert.equal((await get(app, id)).contractTotalCents, 100_000);
  });

  test('a catalogue change never touches a booking', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { rentalPriceCents: 2_500, nameEn: 'Round plate' });
    const food = await make.menuItem(app, { sellingPriceCents: 25_000, costCents: 15_000 });
    const booking = await make.booking(app, { items: [[itemId, 40]], menus: [make.plate([food], 100)] });
    const before = await get(app, booking.id);
    const item = await app.call('items:get', { id: itemId });
    const fields = ['code', 'nameSi', 'categoryId', 'description', 'replacementPriceCents', 'lowStockThreshold'];
    await app.call('items:update', {
      id: itemId, version: item.version, ...Object.fromEntries(fields.map((key) => [key, item[key]])), nameEn: 'Square plate', rentalPriceCents: 9_900,
    });
    await amend(app, booking.id, { venue: 'New hall' });
    const after = await get(app, booking.id);
    assert.equal(after.contractTotalCents, before.contractTotalCents);
    assert.deepEqual([after.rentals[0].nameEn, after.rentals[0].unitPriceCents], ['Round plate', 2_500]);
    const typed = await amendInput(app, booking.id, { rentals: [make.rental(itemId, 40, 2_000)] });
    const error = await app.refuses('bookings:amend', typed, 'VALIDATION');
    assert.ok(error.details.fields['rentals.0.unitPriceCents'], 'the agreed price stays after confirmation');
    assert.match(error.details.fields['rentals.0.unitPriceCents'], /agreed price stays after confirmation/, 'PC-27: no price reduction after confirmation');
  });

  test('a plate keeps its agreed price while its food stays the same (L3)', async (t) => {
    const app = createTestApp(t);
    const [rice, curry] = [await make.menuItem(app, { sellingPriceCents: 30_000 }), await make.menuItem(app, { sellingPriceCents: 20_000 })];
    const plate = (items, servings, agreedPriceCents) => ({ menus: [make.plate(items, servings, { agreedPriceCents })] });
    const booking = await make.booking(app, plate([rice], 100, 28_000));
    const typed = await app.refuses('bookings:amend', await amendInput(app, booking.id, plate([rice], 100, 25_000)), 'VALIDATION');
    assert.match(typed.details.fields['menus.0.agreedPriceCents'], /stays after confirmation/);
    const unticked = await app.refuses('bookings:amend', await amendInput(app, booking.id, plate([rice], 100, null)), 'VALIDATION');
    assert.ok(unticked.details.fields['menus.0.useAgreed']);
    await amend(app, booking.id, plate([rice], 120, 28_000));
    await amend(app, booking.id, plate([rice, curry], 120, 45_000));
    const [menu] = (await get(app, booking.id)).menus;
    assert.deepEqual([menu.servings, menu.agreedPriceCents], [120, 45_000]);
  });

  test('plates are matched by their food, so moving or removing one does not open its price (P8-R2 L-2)', async (t) => {
    const app = createTestApp(t);
    const [rice, curry] = [await make.menuItem(app), await make.menuItem(app)];
    const lunch = (items, agreedPriceCents) => make.plate(items, 50, { agreedPriceCents });
    const booking = await make.booking(app, { menus: [lunch([rice], 28_000), lunch([curry], 20_000)] });
    const removed = await app.refuses('bookings:amend', await amendInput(app, booking.id, { menus: [lunch([curry], 15_000)] }), 'VALIDATION');
    assert.ok(removed.details.fields['menus.0.agreedPriceCents']);
    await amend(app, booking.id, { menus: [lunch([curry], 20_000), lunch([rice], 28_000)] });
    assert.deepEqual((await get(app, booking.id)).menus.map((menu) => menu.agreedPriceCents), [20_000, 28_000]);
    await amend(app, booking.id, { menus: [lunch([curry], 20_000)] });
    assert.equal((await get(app, booking.id)).menus.length, 1);
  });

  test('a draft takes new prices only when asked, and keeps a price typed by hand', async (t) => {
    const app = createTestApp(t);
    const [copied, typed] = [await make.item(app, { rentalPriceCents: 2_500 }), await make.item(app, { rentalPriceCents: 2_500 })];
    const draft = await make.draft(app, { rentals: [make.rental(copied, 10), make.rental(typed, 10, 2_000)] });
    app.db.prepare('UPDATE items SET rental_price_cents = 3000').run();
    assert.equal((await get(app, draft.id)).changedPrices, 2);
    assert.equal((await get(app, draft.id)).contractTotalCents, 45_000);
    await app.call('bookings:refreshPrices', { id: draft.id, version: draft.version });
    const after = await get(app, draft.id);
    assert.deepEqual(after.rentals.map((line) => line.unitPriceCents), [3_000, 2_000]);
    assert.deepEqual([after.contractTotalCents, after.changedPrices], [50_000, 0]);
    app.reconcile();
  });

  test('an agreed plate price replaces the sum of its items (PC-07)', async (t) => {
    const app = createTestApp(t);
    const foods = [await make.menuItem(app), await make.menuItem(app)];
    const booking = await make.booking(app, { menus: [make.plate(foods, 120, { agreedPriceCents: 65_000 })] });
    const { menus: [menu], contractTotalCents } = await get(app, booking.id);
    assert.deepEqual([menu.calculatedPriceCents, menu.agreedPriceCents, contractTotalCents], [50_000, 65_000, 7_800_000]);
    assert.equal(menu.estimate.profitCents, 120 * (65_000 - 30_000));
  });
});

describe('confirming and shortages (I-04 to I-06)', () => {
  test('AV-13: confirming reserves at once, without a payment', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 200 });
    const booking = await make.booking(app, { items: [[itemId, 150]] });
    assert.equal(booking.status, 'confirmed');
    assert.equal(await freeOn(app, itemId, '2026-12-10'), 50);
    assert.equal(await freeOn(app, itemId, '2026-12-11'), 200);
    assert.deepEqual(await app.balance(booking.id), { outstanding: 375_000, received: 0, credits: 0, status: 'unpaid' });
  });

  test('AV-01: bookings that only touch the request in turn share units', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 200 });
    // Each shares two days with the next. A shared last day alone is no overlap (PC-20).
    for (const [quantity, from, to] of [[80, '01', '04'], [70, '03', '06'], [60, '05', '08']]) {
      await make.booking(app, { items: [[itemId, quantity]], from: `2026-12-${from}`, to: `2026-12-${to}` });
    }
    assert.equal(await freeOn(app, itemId, '2026-12-01', '2026-12-08'), 50);
    assert.equal(await freeOn(app, itemId, '2026-12-04', '2026-12-04'), 130, 'the 80 come back on the morning of the 4th');
    await make.booking(app, { items: [[itemId, 50]], from: '2026-12-01', to: '2026-12-08' });
    const error = await app.refuses('bookings:confirm', {
      ...await make.draft(app, { rentals: [make.rental(itemId, 1)], rentalStart: '2026-12-03', rentalEnd: '2026-12-03' })
        .then(({ id, version }) => ({ id, version })), override: null,
    }, 'STOCK_SHORTAGE');
    assert.equal(error.details.items[0].peakDate, '2026-12-03');
  });

  test('OV-01 and AV-09: a shortage stops with the figures and who holds the units', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 200 });
    const holder = await make.booking(app, { items: [[itemId, 150]] });
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 100)], rentalStart: '2026-12-10', rentalEnd: '2026-12-10' });
    const error = await app.refuses('bookings:confirm', { id: draft.id, version: draft.version, override: null }, 'STOCK_SHORTAGE');
    const [item] = error.details.items;
    assert.deepEqual([item.requestedQty, item.availableQty, item.shortQty, item.peakDate], [100, 50, 50, '2026-12-10']);
    assert.deepEqual(item.holders.map(({ bookingId, quantity }) => [bookingId, quantity]), [[holder.id, 150]]);
  });

  test('OV-02 and OV-03: an override needs a reason and leaves one full record for each short item', async (t) => {
    const app = createTestApp(t);
    const [plates, chairs, pots] = [
      await make.item(app, { openingQuantity: 50 }), await make.item(app, { openingQuantity: 20 }), await make.item(app, { openingQuantity: 5 }),
    ];
    const draft = await make.draft(app, {
      rentals: [make.rental(plates, 60), make.rental(chairs, 25), make.rental(pots, 5)], rentalStart: '2026-12-10', rentalEnd: '2026-12-11',
    });
    const seen = [{ itemId: plates, shortQty: 10 }, { itemId: chairs, shortQty: 5 }];
    await app.refuses('bookings:confirm', { id: draft.id, version: draft.version, override: { reason: '  ', seen } }, 'VALIDATION');
    const result = await confirm(app, draft, { reason: 'Borrowing from a friend', seen });
    assert.deepEqual([result.status, result.shortItems], ['confirmed', 2]);
    const { overrides, shortages } = await get(app, draft.id);
    assert.deepEqual(overrides.map((row) => [row.itemId, row.requestedQty, row.availableQty, row.shortQty, row.peakDate, row.reason, row.operator]), [
      [plates, 60, 50, 10, '2026-12-10', 'Borrowing from a friend', 'Nimal'],
      [chairs, 25, 20, 5, '2026-12-10', 'Borrowing from a friend', 'Nimal'],
    ]);
    assert.equal(shortages.length, 2, 'an accepted shortage stays visible until it is really gone');
    assert.equal((await app.call('items:conflicts')).length, 2);
    assert.throws(() => app.db.prepare('DELETE FROM booking_overrides').run(), /permanent/);
  });

  test('OV-04: nobody accepts a shortage that grew after the warning', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100 });
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 110)], rentalStart: '2026-12-10', rentalEnd: '2026-12-10' });
    const seen = [{ itemId, shortQty: 10 }];
    await make.booking(app, { items: [[itemId, 30]] });
    const error = await app.refuses('bookings:confirm',
      { id: draft.id, version: draft.version, override: { reason: 'Accepted 10', seen } }, 'STOCK_SHORTAGE');
    assert.deepEqual([error.details.changed, error.details.items[0].shortQty], [true, 40]);
    await confirm(app, draft, { reason: 'Accepted 40', seen: [{ itemId, shortQty: 40 }] });
    assert.equal((await get(app, draft.id)).overrides[0].shortQty, 40);
  });

  test('OV-06: only asking for more is checked again', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 50 });
    const booking = await make.booking(app, {
      items: [[itemId, 60]], override: { reason: 'Buying more', seen: [{ itemId, shortQty: 10 }] },
    });
    await amend(app, booking.id, { venue: 'Corrected address' });
    await amend(app, booking.id, { rentals: [make.rental(itemId, 55)] });
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { rentals: [make.rental(itemId, 58)] }), 'STOCK_SHORTAGE');
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { returnDate: '2026-12-12' }), 'STOCK_SHORTAGE');
    await amend(app, booking.id, { rentals: [make.rental(itemId, 58)] }, { reason: 'Buying 8', seen: [{ itemId, shortQty: 8 }] });
    assert.equal((await get(app, booking.id)).overrides.length, 2);
  });

  test('AV-15: an amendment counts units that are out and units still to send', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const itemId = await make.item(app, { openingQuantity: 50 });
    const booking = await make.booking(app, { items: [[itemId, 50]], to: '2026-12-12' });
    await make.dispatch(app, booking.id, [[itemId, 30]]);
    await make.collect(app, booking.id, [[itemId, 10]]);
    // 20 out and 30 to send are needed at once, and all 50 exist.
    await amend(app, booking.id, { rentals: [make.rental(itemId, 60)] });
    const error = await app.refuses('bookings:amend', await amendInput(app, booking.id, { rentals: [make.rental(itemId, 61)] }), 'STOCK_SHORTAGE');
    assert.deepEqual([error.details.items[0].requestedQty, error.details.items[0].shortQty], [51, 1]);
  });
});

describe('dates that are over (AV-16, L2)', () => {
  test('are not checked for stock, and the audit entry says so', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const itemId = await make.item(app, { openingQuantity: 5 });
    const booking = await make.booking(app, { items: [[itemId, 10]], from: '2026-12-01', to: '2026-12-02' });
    assert.equal(booking.shortItems, 0);
    const audit = app.lastAudit();
    assert.deepEqual([audit.action, JSON.parse(audit.after_json).stockNotChecked], ['booking.confirmed', 1]);
    assert.match(audit.summary, /dates are over, so stock was not checked/);
    await amend(app, booking.id, { rentals: [make.rental(itemId, 12)] });
    assert.equal(JSON.parse(app.lastAudit().after_json).stockNotChecked, 1);
  });
});

describe('items that are all back (H1)', () => {
  test('are not checked again, so another booking\'s shortage neither shows here nor blocks new dates', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const [plates, chairs] = [await make.item(app, { openingQuantity: 10 }), await make.item(app, { openingQuantity: 50 })];
    const booking = await make.booking(app, { items: [[plates, 10], [chairs, 10]], to: '2026-12-12' });
    await make.dispatch(app, booking.id, [[plates, 10]]);
    await make.collect(app, booking.id, [[plates, 10]]);
    await make.booking(app, { items: [[plates, 15]], from: '2026-12-11', override: { reason: 'Hiring more', seen: [{ itemId: plates, shortQty: 5 }] } });
    assert.deepEqual((await get(app, booking.id)).shortages, []);
    await amend(app, booking.id, { returnDate: '2026-12-13', rentalEnd: '2026-12-13' });
    assert.equal((await get(app, booking.id)).returnDate, '2026-12-13');
    assert.equal((await app.call('bookings:quote', { id: booking.id, ...await contentOf(app, booking.id) })).stock.status, 'enough');
  });
});

describe('price reductions recorded before PC-27 stay within the agreed price (M3)', () => {
  test('an amendment cannot make the price lower than what was already taken off it', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { rentalPriceCents: 10_000 });
    const booking = await make.booking(app, { items: [[itemId, 10]] });
    make.olderPriceCredit(app, booking.id, 60_000);
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { rentals: [make.rental(itemId, 5)] }), 'INVALID_STATE');
    await amend(app, booking.id, { rentals: [make.rental(itemId, 6)] });
    assert.equal((await app.balance(booking.id)).outstanding, 0);
  });
});

describe('changing a confirmed booking', () => {
  test('units that were sent stay on the booking', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const [plates, chairs] = [await make.item(app), await make.item(app)];
    const booking = await make.booking(app, { items: [[plates, 50], [chairs, 10]] });
    await make.dispatch(app, booking.id, [[plates, 30]]);
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { rentals: [make.rental(plates, 29), make.rental(chairs, 10)] }), 'VALIDATION');
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { rentals: [make.rental(chairs, 10)] }), 'VALIDATION');
    await amend(app, booking.id, { rentals: [make.rental(plates, 30)] });
    const after = await get(app, booking.id);
    assert.deepEqual([after.rentals.length, after.remainingQty, after.rentalStatus], [1, 0, 'out']);
    app.reconcile();
  });

  test('a line whose trip was corrected to nothing can be removed', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const [plates, chairs] = [await make.item(app), await make.item(app)];
    const booking = await make.booking(app, { items: [[plates, 50], [chairs, 10]] });
    const trip = await make.dispatch(app, booking.id, [[plates, 30]]);
    const lineId = (await make.lineIds(app, booking.id)).get(plates);
    await app.call('rentals:correctDispatch', {
      requestId: newRequest(), tripId: trip.tripId, reason: 'Wrong booking', lines: [{ lineId, quantity: 0 }],
    });
    await amend(app, booking.id, { rentals: [make.rental(chairs, 10)] });
    assert.deepEqual((await get(app, booking.id)).rentals.map((line) => line.itemId), [chairs]);
    assert.equal((await app.call('rentals:worksheet', { bookingId: booking.id })).lines.length, 1);
    await amend(app, booking.id, { rentals: [make.rental(chairs, 10), make.rental(plates, 5)] });
    assert.deepEqual((await get(app, booking.id)).rentals.map((line) => line.quantity).sort((a, b) => a - b), [5, 10]);
    app.reconcile();
  });

  test('the customer is fixed once money, trips or an invoice exist', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app);
    const booking = await make.booking(app, { items: [[itemId, 5]] });
    const other = await make.customer(app);
    await amend(app, booking.id, { customerId: other });
    await make.pay(app, booking.id, 1_000);
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { customerId: await make.customer(app) }), 'VALIDATION');
  });

  test('a confirmed booking cannot become empty, and the history says what changed', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { nameEn: 'Round plate' });
    const booking = await make.booking(app, { items: [[itemId, 50]] });
    await app.refuses('bookings:amend', await amendInput(app, booking.id, { rentals: [] }), 'INVALID_STATE');
    await amend(app, booking.id, { rentals: [make.rental(itemId, 60)], venue: 'Lake hall' });
    const { history } = await get(app, booking.id);
    assert.match(history[0].summary, /Place: none → Lake hall/);
    assert.match(history[0].summary, /Round plate: 50 → 60/);
    assert.equal(history[0].operator, 'Nimal');
  });
});

describe('status changes', () => {
  test('a finished event may be unpaid, and a paid one may still have equipment out', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const [itemId, food] = [await make.item(app), await make.menuItem(app)];
    const booking = await make.booking(app, { items: [[itemId, 10]], menus: [make.plate([food], 20)] });
    const finish = async () => ({ id: booking.id, version: (await get(app, booking.id)).version });
    const error = await app.refuses('bookings:complete', await finish(), 'INVALID_STATE');
    assert.equal(error.details.blockers.length, 2);
    await make.dispatch(app, booking.id, [[itemId, 10]]);
    await prepare(app, booking.id, 'served');
    await app.refuses('bookings:complete', await finish(), 'INVALID_STATE');
    await make.collect(app, booking.id, [[itemId, 10]]);
    await app.call('bookings:complete', await finish());
    const done = await get(app, booking.id);
    assert.deepEqual([done.status, done.cateringStatus, done.rentalStatus, done.paymentStatus, done.invoiceStatus],
      ['completed', 'served', 'closed', 'unpaid', 'not_issued']);
    await app.refuses('bookings:cancel', await cancelInput(app, booking.id), 'INVALID_STATE');
    await app.refuses('bookings:amend', await amendInput(app, booking.id), 'INVALID_STATE');
    await app.refuses('bookings:reopen', { ...await finish(), reason: '' }, 'VALIDATION');
    await app.call('bookings:reopen', { ...await finish(), reason: 'Closed by mistake' });
    assert.deepEqual([(await get(app, booking.id)).status, (await get(app, booking.id)).completedAt], ['confirmed', null]);
  });

  test('every other move is refused', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app);
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 5)], rentalStart: '2026-12-10', rentalEnd: '2026-12-10' });
    const state = async () => ({ id: draft.id, version: (await get(app, draft.id)).version });
    await app.refuses('bookings:complete', await state(), 'INVALID_STATE');
    await app.refuses('bookings:reopen', { ...await state(), reason: 'x' }, 'INVALID_STATE');
    await app.refuses('bookings:setPreparation', { ...await state(), stage: 'served' }, 'INVALID_STATE');
    await confirm(app, draft);
    await app.refuses('bookings:confirm', { ...await state(), override: null }, 'INVALID_STATE');
    await app.refuses('bookings:updateDraft', { ...await state(), ...await contentOf(app, draft.id) }, 'INVALID_STATE');
    await app.refuses('bookings:refreshPrices', await state(), 'INVALID_STATE');
    await cancel(app, draft.id);
    for (const [channel, extra] of [['confirm', { override: null }], ['complete', {}], ['reopen', { reason: 'x' }]]) {
      await app.refuses(`bookings:${channel}`, { ...await state(), ...extra }, 'INVALID_STATE');
    }
    await app.refuses('bookings:cancel', await cancelInput(app, draft.id), 'INVALID_STATE');
    const history = app.db.prepare('SELECT from_status, to_status FROM booking_status_history WHERE booking_id = ? ORDER BY id').all(draft.id);
    assert.deepEqual(history.map((row) => [row.from_status, row.to_status]), [[null, 'draft'], ['draft', 'confirmed'], ['confirmed', 'cancelled']]);
  });

  test('going back in food preparation needs a reason (Q21)', async (t) => {
    const app = createTestApp(t);
    const booking = await make.booking(app, { menus: [make.plate([await make.menuItem(app)], 20)] });
    await prepare(app, booking.id, 'cooking_started');
    const { ingredientsOrderedAt, cookingStartedAt, displayStatus, version } = await get(app, booking.id);
    assert.ok(ingredientsOrderedAt && cookingStartedAt);
    assert.equal(displayStatus, 'in_progress');
    await app.refuses('bookings:setPreparation', { id: booking.id, version, stage: 'pending' }, 'VALIDATION');
    await prepare(app, booking.id, 'pending', 'Marked the wrong booking');
    assert.equal((await get(app, booking.id)).cateringStatus, 'pending');
  });
});

describe('cancelling (I-12, Q21, PC-14)', () => {
  test('a draft is cancelled and a confirmed booking gives its units back', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100 });
    const draft = await make.draft(app);
    assert.equal((await cancel(app, draft.id)).status, 'cancelled');
    const booking = await make.booking(app, { items: [[itemId, 100]] });
    await cancel(app, booking.id);
    assert.equal(await freeOn(app, itemId, '2026-12-10'), 100);
    const after = await get(app, booking.id);
    assert.deepEqual([after.rentalStatus, after.paymentStatus, after.cancellation.paymentDecision], ['closed', 'no_charge', 'none']);
  });

  test('nothing is charged before preparation starts, and only an agreed amount afterwards', async (t) => {
    const app = createTestApp(t);
    const booking = await make.booking(app, { menus: [make.plate([await make.menuItem(app)], 20)] });
    assert.equal((await get(app, booking.id)).actions.cancelWithCharge, false);
    await app.refuses('bookings:cancel', await cancelInput(app, booking.id, { chargeCents: 50_000 }), 'VALIDATION');
    const itemId = await make.item(app, { openingQuantity: 50 });
    const rentalOnly = await make.booking(app, { items: [[itemId, 1]], from: '2026-12-20' });
    assert.equal((await get(app, rentalOnly.id)).actions.cancelWithCharge, false);
    await app.refuses('bookings:cancel', await cancelInput(app, rentalOnly.id, { chargeCents: 50_000 }), 'VALIDATION');
    await prepare(app, booking.id, 'ingredients_ordered');
    assert.equal((await get(app, booking.id)).actions.cancelWithCharge, true);
    const input = await cancelInput(app, booking.id, { chargeCents: 50_000 });
    const first = await app.call('bookings:cancel', input);
    assert.deepEqual(await app.call('bookings:cancel', input), first, 'a double click charges once');
    const after = await get(app, booking.id);
    assert.deepEqual([after.outstandingCents, after.adjustments.length, after.cancellation.preparationState],
      [50_000, 1, 'ingredients_ordered']);
    await make.pay(app, booking.id, 50_000);
    assert.equal((await app.balance(booking.id)).status, 'paid');
    app.reconcile();
  });

  test('PC-31: once equipment is sent, a cancellation may be charged, with food or without, before any preparation', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 50 });
    const withFood = await make.booking(app, { items: [[itemId, 40]], menus: [make.plate([await make.menuItem(app)], 20)] });
    const rentalOnly = await make.booking(app, { items: [[itemId, 5]] });
    const notSent = await make.booking(app, { items: [[itemId, 5]] });
    await make.dispatch(app, withFood.id, [[itemId, 40]]);
    await make.dispatch(app, rentalOnly.id, [[itemId, 2]]);
    assert.equal((await get(app, notSent.id)).actions.cancelWithCharge, false, 'nothing sent and no food: nothing is owed');
    await app.refuses('bookings:cancel', await cancelInput(app, notSent.id, { chargeCents: 10_000 }), 'VALIDATION');
    for (const [id, out] of [[withFood.id, 40], [rentalOnly.id, 2]]) {
      const before = await get(app, id);
      assert.deepEqual([before.preparationState === 'cooking_started', before.actions.cancelWithCharge], [false, true]);
      await app.call('bookings:cancel', await cancelInput(app, id, { chargeCents: 30_000 }));
      const after = await get(app, id);
      assert.deepEqual([after.status, after.outstandingCents, after.outQty, after.adjustments.length], ['cancelled', 30_000, out, 1],
        'the agreed charge is owed, and I-12: equipment with the customer stays out until it is collected');
    }
    // Sent and then all collected is still sent: the charge stays possible.
    const back = await make.booking(app, { items: [[itemId, 3]], from: '2026-12-20' });
    await make.dispatch(app, back.id, [[itemId, 3]]);
    await make.collect(app, back.id, [[itemId, 3]]);
    assert.equal((await get(app, back.id)).actions.cancelWithCharge, true);
    app.reconcile();
  });

  test('PC-31: a refused charge changes nothing; a draft or a trip corrected to nothing cannot be charged; food removed after ordering can', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 50 });
    const draft = await make.draft(app);
    await app.refuses('bookings:cancel', await cancelInput(app, draft.id, { chargeCents: 1_000 }), 'VALIDATION');
    const corrected = await make.booking(app, { items: [[itemId, 10]] });
    const trip = await make.dispatch(app, corrected.id, [[itemId, 10]]);
    const lineId = (await make.lineIds(app, corrected.id)).get(itemId);
    await app.call('rentals:correctDispatch', {
      requestId: newRequest(), tripId: trip.tripId, reason: 'Wrong booking', lines: [{ lineId, quantity: 0 }],
    });
    assert.equal((await get(app, corrected.id)).actions.cancelWithCharge, false, 'a trip corrected to nothing sent nothing');
    await app.refuses('bookings:cancel', await cancelInput(app, corrected.id, { chargeCents: 1_000 }), 'VALIDATION');
    for (const [id, status] of [[draft.id, 'draft'], [corrected.id, 'confirmed']]) {
      const after = await get(app, id);
      assert.deepEqual([after.status, after.adjustments.length, after.cancellation ?? null], [status, 0, null], 'a refused cancel changes nothing');
    }

    // Q21: once the vegetables were ordered the point has passed, even if the food is later taken off the booking.
    const food = await make.booking(app, { items: [[itemId, 5]], menus: [make.plate([await make.menuItem(app)], 20)], from: '2026-12-20' });
    await prepare(app, food.id, 'ingredients_ordered');
    await amend(app, food.id, { menus: [] });
    assert.deepEqual([(await get(app, food.id)).preparationState, (await get(app, food.id)).actions.cancelWithCharge], ['not_applicable', true]);
    await app.call('bookings:cancel', await cancelInput(app, food.id, { chargeCents: 20_000 }));
    assert.equal((await get(app, food.id)).outstandingCents, 20_000);
    app.reconcile();
  });

  test('F-08: the cancel window starts from the balance the booking will have once cancelled', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 50 });
    const booking = await make.booking(app, { items: [[itemId, 10]] });
    await make.dispatch(app, booking.id, [[itemId, 10]]);
    await make.collect(app, booking.id, [[itemId, 9, 1]]);
    const damage = (await get(app, booking.id)).losses.find((loss) => loss.chargeStatus === 'pending');
    await app.call('rentals:chargeLoss', { requestId: newRequest(), lossId: damage.id });
    await make.pay(app, booking.id, 50_000);
    make.olderPriceCredit(app, booking.id, 5_000, 'Late');
    const before = await get(app, booking.id);
    // Rent 25,000 + damage 45,000 - price reduction 5,000 - received 50,000. Cancelled, only the damage and the money count.
    assert.deepEqual([before.outstandingCents, before.outstandingIfCancelledCents], [15_000, -5_000]);
    await cancel(app, booking.id);
    assert.equal((await get(app, booking.id)).outstandingCents, before.outstandingIfCancelledCents);
    app.reconcile();
  });

  test('FN-02: an advance becomes credit, and is refunded now or later', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { rentalPriceCents: 60_000 });
    const refund = { amountCents: 1_000_000, method: 'cash', entryDate: '2026-12-01', reference: '' };
    const later = await make.booking(app, { items: [[itemId, 100]] });
    await make.pay(app, later.id, 1_000_000);
    await cancel(app, later.id);
    assert.deepEqual(await app.balance(later.id), { outstanding: -1_000_000, received: 1_000_000, credits: 0, status: 'in_credit' });
    assert.equal((await get(app, later.id)).cancellation.paymentDecision, 'refund_later');

    const now = await make.booking(app, { items: [[itemId, 100]] });
    await make.pay(app, now.id, 1_000_000);
    await app.refuses('bookings:cancel', await cancelInput(app, now.id, { refund: { ...refund, amountCents: 1_000_001 } }), 'VALIDATION');
    assert.equal((await get(app, now.id)).status, 'confirmed', 'a refused refund cancels nothing');
    await cancel(app, now.id, { refund });
    const after = await get(app, now.id);
    assert.deepEqual([after.outstandingCents, after.payments.map((entry) => entry.type), after.cancellation.paymentDecision],
      [0, ['payment', 'refund'], 'refunded']);
    app.reconcile();
  });
});

describe('lists and calendar', () => {
  test('tabs, filters and search agree with the counts', async (t) => {
    const app = createTestApp(t, { today: '2026-12-10' });
    const itemId = await make.item(app, { openingQuantity: 100 });
    const draft = await make.draft(app, { eventName: 'Wedding' });
    const out = await make.booking(app, { items: [[itemId, 10]] });
    await make.dispatch(app, out.id, [[itemId, 10]]);
    const paid = await make.booking(app, { items: [[itemId, 10]], from: '2026-12-20' });
    await make.pay(app, paid.id, 25_000);
    const gone = await make.booking(app, { items: [[itemId, 10]], from: '2026-12-21' });
    await cancel(app, gone.id);
    const idsOf = async (filter) => (await app.call('bookings:list', filter)).rows.map((row) => row.id).sort((a, b) => a - b);
    const expected = { all: [draft.id, out.id, paid.id, gone.id], drafts: [draft.id], upcoming: [out.id, paid.id], out: [out.id], owes: [out.id], ready: [out.id, paid.id] };
    const counts = await app.call('bookings:counts');
    for (const [view, ids] of Object.entries(expected)) {
      assert.deepEqual(await idsOf({ view }), ids, view);
      assert.equal(counts[view === 'all' ? 'allBookings' : view], ids.length, view);
    }
    assert.deepEqual(await idsOf({ search: 'wedd' }), [draft.id]);
    assert.deepEqual(await idsOf({ status: 'cancelled' }), [gone.id]);
    assert.deepEqual(await idsOf({ payment: 'paid' }), [paid.id]);
    assert.deepEqual(await idsOf({ eventFrom: '2026-12-20', eventTo: '2026-12-20' }), [paid.id]);
    assert.deepEqual(await idsOf({ rental: 'overdue' }), []);
    app.travel('2026-12-11');
    assert.deepEqual(await idsOf({ rental: 'overdue' }), [out.id]);
  });

  test('the shortage filter finds bookings that cannot all be served', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { openingQuantity: 100 });
    const first = await make.booking(app, { items: [[itemId, 80]] });
    await make.booking(app, { items: [[itemId, 10]], from: '2026-12-15' });
    const second = await make.booking(app, { items: [[itemId, 30]], override: { reason: 'Hiring', seen: [{ itemId, shortQty: 10 }] } });
    const { rows } = await app.call('bookings:list', { shortage: true });
    assert.deepEqual(rows.map((row) => row.id).sort((a, b) => a - b), [first.id, second.id]);
    assert.ok(rows.every((row) => row.hasShortage));
  });

  test('the calendar shows the event, the send-out and the collection on their own days', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app);
    const booking = await make.booking(app, {
      items: [[itemId, 10]], from: '2026-12-10', to: '2026-12-11', dispatchDate: '2026-12-09', returnDate: '2026-12-12',
    });
    const entries = await app.call('bookings:calendar', { from: '2026-12-01', to: '2026-12-31' });
    assert.deepEqual(entries.map(({ kind, date }) => [kind, date]), [['dispatch', '2026-12-09'], ['event', '2026-12-10'], ['collect', '2026-12-12']]);
    await cancel(app, booking.id);
    assert.deepEqual(await app.call('bookings:calendar', { from: '2026-12-01', to: '2026-12-31' }), []);
  });
});
