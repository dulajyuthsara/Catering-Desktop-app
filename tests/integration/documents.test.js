import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { createDesktop } from '../../src/main/app/desktop.js';
import { createDocumentStore } from '../../src/main/app/protocol.js';
import { AppError } from '../../src/main/domain/errors.js';
import { formatAmount, parseMoney } from '../../src/shared/money.js';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const TODAY = '2026-12-10';
const IMAGE = '<img src=x onerror=alert(1)>';
const SCRIPT = '"><script>alert(2)</script>';
const SI = '\u0DC1\u0DCA\u200D\u0DBB\u0DD3 \u0DBD\u0D82\u0D9A\u0DCF';
const png = (fill) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, fill)]);

/** The real registry, services and desktop adapter. Only Windows and the hidden window are replaced. */
async function start(t, { today = TODAY } = {}) {
  const desktop = {};
  const app = createTestApp(t, { today, desktop });
  const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-documents-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const store = createDocumentStore();
  const host = {
    file: null, offered: null, made: [], printed: [], answer: true, fails: false,
    pickSaveFile: async (options) => { host.offered = options; return host.file; },
    makePdf: async (document) => {
      if (host.fails) throw new AppError('DOCUMENT_FAILED', 'The document could not be saved.');
      host.made.push(document);
      return Buffer.from('%PDF-test');
    },
    print: async (document) => { host.printed.push(document); return host.answer; },
  };
  Object.assign(desktop, createDesktop({
    context: app.context, services: app.services, paths: { folder: path.join(folder, 'records') }, appVersion: 'test', documents: store, restore: null,
    logger: { info() {}, warn() {}, error() {} }, host,
  }));
  const itemId = await make.item(app, { openingQuantity: 500, nameEn: 'Round plate', nameSi: SI });
  return {
    app, host, itemId, folder,
    preview: (source) => app.call('documents:preview', source),
    async page(source) {
      const { url } = await app.call('documents:preview', source);
      assert.match(url, /^app:\/\/document\/[0-9a-f]{48}$/);
      return store.get(url.split('/').at(-1));
    },
  };
}

const issue = async (app, bookingId) => app.call('invoices:issue', {
  requestId: newRequest(), bookingId, fingerprint: (await app.call('invoices:preview', { bookingId })).fingerprint,
});
const follow = async (app, action, invoice) => {
  const link = action === 'revise' ? { replacesId: invoice.id } : { supplementsId: invoice.id };
  const { fingerprint } = await app.call('invoices:preview', { bookingId: invoice.bookingId, ...link });
  return app.call(`invoices:${action}`, {
    requestId: newRequest(), invoiceId: invoice.id, fingerprint, ...(action === 'revise' ? { reason: 'SECRET-VOID' } : {}),
  });
};
const lose = async (app, bookingId, itemId, quantity) => app.call('rentals:confirmLost', {
  requestId: newRequest(), bookingId, lineId: (await make.lineIds(app, bookingId)).get(itemId), missingId: null, quantity, decision: 'charge', reason: 'SECRET-LOSS',
});
const tripsOf = async (app, bookingId) => (await app.call('rentals:worksheet', { bookingId })).trips.dispatches;

/** What a reader sees: no tags, no styles, entities resolved. */
const textOf = (page) => page.replace(/<style>.*?<\/style>/gs, '').replace(/<[^>]*>/g, '\n').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\u00A0/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

const cents = (text) => {
  const plain = text.replace('\u00A0', ' ');
  return plain.startsWith('-') ? -parseMoney(plain.slice(1)) : parseMoney(plain);
};
/** The figures as printed: the last cell of each charge, and the totals by their label. */
function figuresOf(page) {
  const [charges, rest] = page.split('<tbody class="totals">');
  const totals = rest.split('</tbody>')[0];
  return {
    lines: [...charges.matchAll(/<td class="number">([^<]+)<\/td><\/tr>/g)].map(([, text]) => cents(text)),
    after: (label) => cents(new RegExp(`>${label}[^<]*</td><td class="number">([^<]+)<`).exec(totals)[1]),
  };
}
const sum = (values) => values.reduce((total, value) => total + value, 0);

describe('what may be asked for (S-02)', () => {
  test('unknown kinds, extra fields, HTML, paths and file names are refused', async (t) => {
    const { app } = await start(t);
    const wrong = [
      undefined, {}, { kind: 'quotation', id: 1 }, { kind: 'invoice' }, { kind: 'invoice', id: '1' }, { kind: 'invoice', id: 1, html: '<p>' },
      { kind: 'invoice', id: 1, fileName: 'C:\\x.pdf' }, { kind: 'invoice', id: 1, tripId: 1 },
      { kind: 'invoice_preview', bookingId: 1, replacesId: 1, supplementsId: 1 }, { kind: 'dispatch_note', tripId: 1, path: 'x' },
      { kind: 'report', key: '../x', filters: {} }, { kind: 'report', key: 'cash-book', filters: { sql: '1' } },
    ];
    const missing = [{ kind: 'invoice', id: 99 }, { kind: 'invoice_preview', bookingId: 99 }, { kind: 'dispatch_note', tripId: 99 }, { kind: 'report', key: 'no-such' }];
    for (const channel of ['documents:preview', 'documents:savePdf', 'documents:print']) {
      for (const source of wrong) await app.refuses(channel, source, 'VALIDATION');
      for (const source of missing) await app.refuses(channel, source, 'NOT_FOUND');
    }
  });

  test('every report takes the same filters on paper as on the screen', async (t) => {
    const { app, itemId } = await start(t);
    const { id: bookingId } = await make.booking(app, { items: [[itemId, 1]] });
    const { customerId } = await app.call('bookings:get', { id: bookingId });
    const values = {
      from: TODAY, to: TODAY, search: 'a', method: 'cash', customerId, itemId, bookingStatus: 'confirmed', paymentStatus: 'unpaid',
      itemCategoryId: app.context.sql('SELECT MIN(id) AS id FROM categories').get().id,
      expenseCategoryId: app.context.sql('SELECT MIN(id) AS id FROM expense_categories').get().id,
    };
    for (const { key, title, filters } of await app.call('reports:list')) {
      const source = { key, filters: Object.fromEntries(filters.map((name) => [name, values[name]])) };
      await app.call('reports:run', source);
      assert.equal((await app.call('documents:preview', { kind: 'report', ...source })).title, title);
    }
  });
});

describe('stored text', () => {
  test('is text in every document and never markup', async (t) => {
    const { app, page } = await start(t);
    await app.call('settings:updateBusiness', {
      name: `Business ${IMAGE}`, address: `Address ${SCRIPT}`, phone: '011 <b>0</b>', terms: `Terms ${IMAGE} ${SCRIPT}`,
    });
    const itemId = await make.item(app, { nameEn: `Item ${IMAGE}`, nameSi: `${SI} ${SCRIPT}` });
    const food = await make.menuItem(app, { nameEn: `Dish ${SCRIPT}`, nameSi: `${SI} ${IMAGE}` });
    const customerId = await make.customer(app, { name: `Customer ${IMAGE}`, address: `Home ${SCRIPT}` });
    const { id } = await make.booking(app, {
      customerId, eventName: `Event ${SCRIPT}`, venue: `Venue ${IMAGE}`, transportRequired: true, transportNote: `Road ${IMAGE}`, items: [[itemId, 10]],
      menus: [make.plate([food], 5, { name: `Plate ${IMAGE}` })], extras: [{ description: `Extra ${SCRIPT}`, amountCents: 100 }],
    });
    await make.dispatch(app, id, [[itemId, 5]], { responsiblePerson: `Person ${IMAGE}`, vehicle: `Van ${SCRIPT}`, notes: `Notes ${IMAGE}` });
    const [trip] = await tripsOf(app, id);
    const invoiceTexts = [
      ['Business', IMAGE], ['Address', SCRIPT], ['Terms', IMAGE], ['Item', IMAGE], [SI, SCRIPT], ['Dish', SCRIPT], ['Customer', IMAGE],
      ['Home', SCRIPT], ['Event', SCRIPT], ['Venue', IMAGE], ['Plate', IMAGE], ['Extra', SCRIPT],
    ];
    const pages = [
      [invoiceTexts, await page({ kind: 'invoice_preview', bookingId: id })],
      [invoiceTexts, await page({ kind: 'invoice', id: (await issue(app, id)).id })],
      [[['Item', IMAGE], [SI, SCRIPT], ['Customer', IMAGE], ['Event', SCRIPT], ['Venue', IMAGE], ['Road', IMAGE], ['Person', IMAGE], ['Van', SCRIPT], ['Notes', IMAGE]],
        await page({ kind: 'dispatch_note', tripId: trip.id })],
      [[['Business', IMAGE], ['Customer', IMAGE], ['Event', SCRIPT]], await page({ kind: 'report', key: 'bookings', filters: { customerId } })],
    ];
    for (const [texts, markup] of pages) {
      assert.doesNotMatch(markup, /<script|<img|<b>/i);
      for (const [before, hostile] of texts) assert.ok(textOf(markup).includes(`${before} ${hostile}`), `${before} ${hostile}`);
    }
  });

  test('a document loads only bundled fonts and the stored logo (S-01)', async (t) => {
    const { app, itemId, page } = await start(t);
    app.services.settings.setLogo(png(1));
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    for (const source of [{ kind: 'invoice', id: (await issue(app, id)).id }, { kind: 'report', key: 'cash-book' }]) {
      const addresses = [...(await page(source)).matchAll(/(?:src="|url\("?|href="|@import ")([^"]+)/g)].map(([, address]) => address);
      assert.ok(addresses.length >= 6);
      for (const address of addresses) {
        const [, font] = /^app:\/\/ui\/(?:assets\/fonts\/([\w-]+\.woff2)|logo\/[0-9a-f]{64})$/.exec(address) ?? assert.fail(address);
        if (font) assert.ok(existsSync(new URL(`../../src/renderer/assets/fonts/${font}`, import.meta.url)), font);
      }
    }
  });
});

describe('customer documents', () => {
  test('F-13: no cost, margin, internal instruction, shortage note or reason', async (t) => {
    const { app, itemId, page } = await start(t);
    const food = await make.menuItem(app, { sellingPriceCents: 65_000, costCents: 41_357, notes: 'SECRET-DISH' });
    const customerId = await make.customer(app, { notes: 'SECRET-CUSTOMER' });
    const { id } = await make.booking(app, {
      customerId, items: [[itemId, 510]], menus: [make.plate([food], 10, { notes: 'SECRET-PLATE' })], instructions: 'SECRET-A', cateringInstructions: 'SECRET-B',
      transportRequired: true, transportNote: 'SECRET-ROAD', override: { reason: 'SECRET-SHORT', seen: [{ itemId, shortQty: 10 }] },
    });
    make.olderPriceCredit(app, id, 5_000, 'SECRET-CREDIT');
    await make.pay(app, id, 1_000, { notes: 'SECRET-PAYMENT' });
    const pages = [await page({ kind: 'invoice_preview', bookingId: id }), await page({ kind: 'quotation', bookingId: id })];
    const first = await issue(app, id);
    await make.dispatch(app, id, [[itemId, 100]]);
    await lose(app, id, itemId, 2);
    const second = await follow(app, 'supplement', first);
    const third = await follow(app, 'revise', first);
    for (const invoice of [first, second, third]) pages.push(await page({ kind: 'invoice', id: invoice.id }));
    for (const markup of pages) {
      assert.doesNotMatch(markup, /SECRET|413\.57|4,135\.70|236\.43/);
      assert.doesNotMatch(textOf(markup), /cost|margin|markup|profit|estimate|short|\bVAT\b|signature/i);
    }
  });

  test('IN-09: a reprint after every change is the same document', async (t) => {
    const { app, itemId, page } = await start(t);
    app.services.settings.setLogo(png(1));
    const customerId = await make.customer(app, { name: 'Original Name', address: '1 Old Street' });
    const { id } = await make.booking(app, { customerId, items: [[itemId, 10]], menus: [make.plate([await make.menuItem(app)], 5)] });
    await make.pay(app, id, 5_000);
    const source = { kind: 'invoice', id: (await issue(app, id)).id };
    const before = await page(source);
    app.db.prepare("UPDATE items SET rental_price_cents = 9900, name_en = 'Other'").run();
    app.db.prepare("UPDATE menu_items SET selling_price_cents = 9900, name_en = 'Other'").run();
    app.services.settings.setLogo(png(2));
    await app.call('settings:updateBusiness', { name: 'New Business', address: '9 New Road', phone: '011 999 9999', terms: 'New terms.' });
    const customer = await app.call('customers:get', { id: customerId });
    await app.call('customers:update', {
      id: customerId, version: customer.version, name: 'New Name', phone: '077 999 9999', phoneAlt: '', address: '2 New Street', email: '', notes: '',
    });
    app.travel('2028-02-29');
    assert.equal(await page(source), before);
    assert.match(await page({ kind: 'invoice_preview', bookingId: id, replacesId: source.id }), /New Business/, 'the next invoice uses the new details');
  });

  test('printed lines add up to the total, and the balance is the shared one (F-08)', async (t) => {
    const { app, itemId, page } = await start(t);
    const { id } = await make.booking(app, {
      items: [[itemId, 123]], menus: [make.plate([await make.menuItem(app, { sellingPriceCents: 33_333 })], 77)], transportChargeCents: 350_050,
      extras: [{ description: 'Setup', amountCents: 20_001 }], discountCents: 10_007, discountReason: 'Regular',
    });
    await make.pay(app, id, 100_003);
    const { lines, after } = figuresOf(await page({ kind: 'invoice', id: (await issue(app, id)).id }));
    const booking = await app.call('bookings:get', { id });
    assert.equal(lines.length, 5);
    assert.deepEqual([sum(lines), after('Total'), after('Payments received'), after('Balance due')],
      [booking.billableCents, booking.billableCents, booking.receivedCents, booking.outstandingCents]);
  });

  test('first and supplementary invoice together are the charges of the booking (PC-24)', async (t) => {
    const { app, itemId, page } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 100]] });
    await make.pay(app, id, 50_000);
    const first = await issue(app, id);
    await make.dispatch(app, id, [[itemId, 100]]);
    await lose(app, id, itemId, 2);
    const second = await follow(app, 'supplement', first);
    const markup = await page({ kind: 'invoice', id: second.id });
    const [one, two] = [figuresOf(await page({ kind: 'invoice', id: first.id })), figuresOf(markup)];
    const booking = await app.call('bookings:get', { id });
    assert.equal(one.after('Total') + two.after('Total of this invoice'), booking.billableCents);
    assert.deepEqual(
      [sum(two.lines), two.after('Earlier charges'), two.after('Booking total'), two.after('Payments received'), two.after('Balance due for the booking')],
      [90_000, 250_000, booking.billableCents, 50_000, booking.outstandingCents],
    );
    assert.match(textOf(markup), /^Supplementary invoice\nINV-0002$/m);
    assert.match(textOf(markup), /This adds to INV-0001 of 10 Dec 2026/);

    const third = await follow(app, 'revise', first);
    assert.match(textOf(await page({ kind: 'invoice', id: third.id })), /This replaces INV-0001 of 10 Dec 2026/);
    assert.match(textOf(await page({ kind: 'invoice', id: first.id })), /VOID since 10 Dec 2026\. INV-0003 replaces it\./);
    assert.match(textOf(await page({ kind: 'invoice', id: second.id })), /VOID since 10 Dec 2026\./);
  });

  test('money after issue is a separate block, and the frozen part stays', async (t) => {
    const { app, itemId, page } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 100]] });
    const { id: paymentId } = await make.pay(app, id, 100_000);
    const invoice = await issue(app, id);
    const source = { kind: 'invoice', id: invoice.id };
    const before = await page(source);
    assert.doesNotMatch(before, /as at/);
    app.travel('2026-12-20');
    // A returned cheque and a new payment of the same amount: the sum is equal, and still it is news.
    await app.call('payments:reverse', { requestId: newRequest(), paymentId, reason: 'SECRET-REVERSAL' });
    await make.pay(app, id, 100_000, { method: 'bank_transfer' });
    const after = await page(source);
    const [block] = /<section class="since">.*?<\/section>/s.exec(after);
    assert.equal(after.replace(block, ''), before);
    assert.deepEqual(textOf(block).split('\n'), [
      'Payments received as at 20 Dec 2026', 'Booking total', 'LKR 2,500.00', '20 Dec 2026, bank transfer (PAY-0003)', '1,000.00',
      'Payments received', 'LKR 1,000.00', 'Balance due on this day', 'LKR 1,500.00',
    ]);
    await app.call('invoices:void', { invoiceId: invoice.id, reason: 'SECRET' });
    assert.doesNotMatch(await page(source), /as at|SECRET/, 'nobody pays a void invoice');
  });

  test('a preview is titled as one, has no number, and changes nothing', async (t) => {
    const { app, itemId, page, preview } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const before = app.fingerprint();
    const source = { kind: 'invoice_preview', bookingId: id };
    const { title, fileName } = await preview(source);
    assert.deepEqual([title, fileName], ['Preview for BK-0001', 'Preview-BK-0001.pdf']);
    const text = textOf(await page(source));
    assert.match(text, /^Preview$/m);
    assert.match(text, /not an invoice yet/);
    assert.doesNotMatch(text, /INV-/);
    assert.equal(app.fingerprint(), before);
  });

  test('paid in full, overpaid and cancelled are said in words', async (t) => {
    const { app, itemId, page } = await start(t);
    const paid = await make.booking(app, { items: [[itemId, 100]] });
    await make.pay(app, paid.id, 250_000);
    assert.equal(figuresOf(await page({ kind: 'invoice_preview', bookingId: paid.id })).after('Balance due \\(paid in full\\)'), 0);
    await make.pay(app, paid.id, 10_000, { keepExtra: true });
    assert.equal(figuresOf(await page({ kind: 'invoice_preview', bookingId: paid.id })).after('In credit'), 10_000);

    const { id } = await make.booking(app, { menus: [make.plate([await make.menuItem(app)], 20)] });
    let { version } = await app.call('bookings:get', { id });
    ({ version } = await app.call('bookings:setPreparation', { id, version, stage: 'cooking_started' }));
    await app.call('bookings:cancel', { requestId: newRequest(), id, version, reason: 'SECRET', chargeCents: 100_000 });
    const markup = await page({ kind: 'invoice', id: (await issue(app, id)).id });
    assert.match(textOf(markup), /The booking was cancelled/);
    assert.deepEqual(figuresOf(markup).lines, [100_000]);
    assert.doesNotMatch(markup, /SECRET/);
  });

  test('a damaged or unknown stored copy is refused in plain words', async (t) => {
    const { app, itemId } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const source = { kind: 'invoice', id: (await issue(app, id)).id };
    const { get } = app.services.invoices;
    const change = (edit) => { app.services.invoices.get = (invoiceId) => edit(get(invoiceId)); };
    change((invoice) => ({ ...invoice, isIntact: false }));
    for (const channel of ['documents:preview', 'documents:savePdf', 'documents:print']) {
      assert.match((await app.refuses(channel, source, 'DOCUMENT_DAMAGED')).message, /INV-0001 is damaged.*Nothing was changed/);
    }
    change((invoice) => ({ ...invoice, snapshot: { ...invoice.snapshot, totalCents: 1 } }));
    assert.match((await app.refuses('documents:preview', source, 'DOCUMENT_DAMAGED')).message, /do not add up/);
    change((invoice) => ({ ...invoice, snapshot: { ...invoice.snapshot, templateVersion: 2 } }));
    await app.refuses('documents:preview', source, 'DOCUMENT_TOO_NEW');
  });
});

test('a dispatch note shows its own trip, what was left after it, and no prices', async (t) => {
  const { app, itemId, page, preview } = await start(t);
  const other = await make.item(app, { nameEn: 'Not on this trip' });
  const customerId = await make.customer(app, { name: 'Nimali', phone: '077 111 2222', phoneAlt: '011 333 4444' });
  const { id } = await make.booking(app, { customerId, venue: 'Test Hall', instructions: 'SECRET', items: [[itemId, 200], [other, 5]] });
  await make.dispatch(app, id, [[itemId, 120]], { tripTime: '07:30', responsiblePerson: 'Sunil', vehicle: 'Van 1', notes: 'Side gate' });
  await make.dispatch(app, id, [[itemId, 50]]);
  const rows = (markup) => [...markup.matchAll(/<tr><td class="code">.*?<\/tr>/gs)].map(([row]) => textOf(row).split('\n'));
  const [first, second] = await tripsOf(app, id);
  const code = first.lines[0].itemCode;
  const markup = await page({ kind: 'dispatch_note', tripId: first.id });
  assert.deepEqual(rows(markup), [[code, 'Round plate', SI, '120', '200', '80']], 'the second trip does not change the first note');
  assert.deepEqual(rows(await page({ kind: 'dispatch_note', tripId: second.id })), [[code, 'Round plate', SI, '50', '200', '30']]);
  const text = textOf(markup);
  for (const part of [
    'OUT-0001', 'Trip 1 for BK-0001', 'Nimali', '077 111 2222, 011 333 4444', 'Test Hall', 'Thu 10 Dec 2026, 7:30 AM', 'Sunil', 'Van 1', 'Side gate',
    'Internal - not for the customer',
  ]) assert.ok(text.includes(part), part);
  assert.doesNotMatch(text, /LKR|\d\.\d\d|SECRET|Not on this trip/);
  assert.equal((await preview({ kind: 'dispatch_note', tripId: first.id })).fileName, 'OUT-0001.pdf');

  // RL-06: the correction is a trip of its own, and the first note shows its result.
  const lineId = (await make.lineIds(app, id)).get(itemId);
  const correction = await app.call('rentals:correctDispatch', {
    requestId: newRequest(), tripId: first.id, reason: 'Miscounted', lines: [{ lineId, quantity: 100 }],
  });
  assert.deepEqual(rows(await page({ kind: 'dispatch_note', tripId: first.id }))[0].slice(3), ['100', '200', '100']);
  assert.deepEqual(rows(await page({ kind: 'dispatch_note', tripId: second.id }))[0].slice(3), ['50', '200', '50']);
  assert.match((await app.refuses('documents:preview', { kind: 'dispatch_note', tripId: correction.tripId }, 'INVALID_STATE')).message, /only corrects OUT-0001/);
});

describe('reports', () => {
  test('rows and totals equal the screen, for every report', async (t) => {
    const { app, itemId, page } = await start(t);
    const food = await make.menuItem(app);
    for (let index = 1; index <= 4; index += 1) {
      const { id } = await make.booking(app, { from: `2026-12-${10 + index}`, items: [[itemId, index * 10]], menus: [make.plate([food], index)] });
      await make.pay(app, id, index * 1_234, index % 2 ? {} : { method: 'cheque', chequeNumber: '1', chequeBank: 'Bank' });
    }
    const shown = { money: formatAmount, number: (value) => value.toLocaleString('en-US'), percent: (value) => `${value.toFixed(2)}%` };
    let compared = 0;
    for (const { key, isEstimate, filters } of await app.call('reports:list')) {
      const source = { key, filters: filters.includes('from') ? { from: '2026-12-01', to: '2026-12-31' } : {} };
      const report = await app.call('reports:run', source);
      const markup = await page({ kind: 'report', ...source });
      const text = textOf(markup);
      assert.equal((markup.match(/<tr class="(strong)?">/g) ?? []).length, sum(report.sections.map((section) => section.rows.length)), key);
      if (report.totals) {
        const [total] = /<tr class="grand total">.*?<\/tr>/s.exec(markup);
        const cells = [...total.matchAll(/<td class="[a-z]+">([^<]*)<\/td>/g)].map(([, value]) => value);
        report.columns.forEach((column, index) => {
          const value = report.totals[column.key];
          if (value === undefined || value === null) return;
          assert.equal(cells[index], shown[column.type](value), `${key} ${column.key}`);
          compared += 1;
        });
      }
      for (const { label, value } of report.filterLabels) assert.ok(text.includes(`${label}\n${value}`), `${key} ${label}`);
      for (const note of report.notes) assert.ok(text.includes(note), key);
      assert.equal(/^Estimated$/m.test(text), isEstimate, key);
      assert.equal(markup.includes('size: A4 landscape'), report.columns.length > 6, key);
      assert.ok(text.includes('Internal - not for the customer'));
    }
    assert.ok(compared > 30, `${compared} totals were compared`);
  });

  test('an empty report says so, and one that is too long for paper is refused', async (t) => {
    const { app, page } = await start(t);
    assert.match(textOf(await page({ kind: 'report', key: 'overdue-returns' })), /No entries for these filters/);
    const { run } = app.services.reports;
    app.services.reports.run = (input) => ({ ...run(input), rowCount: 5_001 });
    assert.match((await app.refuses('documents:savePdf', { kind: 'report', key: 'cash-book' }, 'REPORT_TOO_LONG')).message, /5,001 rows.*Excel/);
  });
});

describe('save and print', () => {
  test('both use the document of the preview, unchanged', async (t) => {
    const { app, host, itemId, page, folder } = await start(t);
    await app.call('settings:setInvoiceNumbering', { prefix: 'INV/26-', nextNumber: 7 });
    await app.call('settings:updatePreferences', { printerName: 'Office' });
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const source = { kind: 'invoice', id: (await issue(app, id)).id };
    host.file = path.join(folder, 'bill.pdf');
    assert.deepEqual(await app.call('documents:savePdf', source), { fileName: 'bill.pdf' });
    assert.deepEqual([host.offered.fileName, host.offered.extension], ['INV-26-0007.pdf', 'pdf'], 'a slash is not possible in a file name');
    assert.equal(readFileSync(host.file, 'utf8'), '%PDF-test');
    assert.deepEqual(await app.call('documents:print', source), { printed: true });
    const markup = await page(source);
    assert.deepEqual(host.made, [{ html: markup, landscape: false }]);
    assert.deepEqual(host.printed, [{ html: markup, landscape: false, printerName: 'Office' }]);
    host.answer = false;
    assert.deepEqual(await app.call('documents:print', source), { printed: false });
    host.file = path.join(folder, 'report.pdf');
    await app.call('documents:savePdf', { kind: 'report', key: 'bookings', filters: { from: '2026-12-01', to: '2026-12-31' } });
    assert.deepEqual([host.offered.fileName, host.made.at(-1).landscape], ['bookings_2026-12-01_to_2026-12-31.pdf', true]);
  });

  test('closing the window makes nothing, and IN-04: a failed PDF leaves the invoice issued', async (t) => {
    const { app, host, itemId, folder } = await start(t);
    const { id } = await make.booking(app, { items: [[itemId, 10]] });
    const invoice = await issue(app, id);
    const source = { kind: 'invoice', id: invoice.id };
    assert.equal(await app.call('documents:savePdf', source), null);
    assert.equal(host.made.length, 0);
    host.file = path.join(folder, 'bill.pdf');
    host.fails = true;
    await app.refuses('documents:savePdf', source, 'DOCUMENT_FAILED');
    assert.deepEqual(readdirSync(folder), [], 'no empty or half-written file');
    host.fails = false;
    await app.call('documents:savePdf', source);
    assert.match(host.made[0].html, /INV-0001/);
    assert.equal((await app.call('invoices:list', {})).total, 1);
  });
});

describe('quotations (PC-29)', () => {
  test('a draft gets a quotation with the agreed price only, and nothing is recorded', async (t) => {
    const { app, itemId, page, host } = await start(t);
    const customerId = await make.customer(app, { name: 'Perera' });
    const draft = await make.draft(app, {
      customerId, rentals: [make.rental(itemId, 40)], rentalStart: '2026-12-20', rentalEnd: '2026-12-21', eventDate: '2026-12-20',
      transportChargeCents: 5_000, discountBp: 1_000, discountReason: 'Regular customer',
    });
    const { contractTotalCents } = await app.call('bookings:get', { id: draft.id });
    const before = app.fingerprint();
    const text = textOf(await page({ kind: 'quotation', bookingId: draft.id }));
    assert.match(text, /^Quotation$/m);
    assert.match(text, new RegExp(draft.ref));
    assert.match(text, /This is a quotation, not an invoice\. The equipment is reserved only when the booking is confirmed\./);
    assert.match(text, /Discount 10%/);
    assert.match(text, new RegExp(`Total\n\\S*\\s?${formatAmount(contractTotalCents).replace('.', '\\.')}`));
    assert.doesNotMatch(text, /Balance due|Payments received|INV-/);
    await app.call('documents:savePdf', { kind: 'quotation', bookingId: draft.id });
    assert.equal(host.offered.fileName, `Quotation-${draft.ref}.pdf`);
    assert.equal(app.fingerprint(), before, 'a quotation records nothing, not even a number');
  });

  test('a confirmed booking gets one too, without its payments', async (t) => {
    const { app, itemId, page } = await start(t);
    const booking = await make.booking(app, { items: [[itemId, 10]] });
    await make.pay(app, booking.id, 1_000);
    const text = textOf(await page({ kind: 'quotation', bookingId: booking.id }));
    assert.match(text, /The booking is confirmed and these prices are agreed\./);
    assert.doesNotMatch(text, /Payments received|Balance due|In credit/);
  });

  test('none for a cancelled or empty booking, or without the business details', async (t) => {
    const { app, itemId } = await start(t);
    const cancelled = await make.booking(app, { items: [[itemId, 10]] });
    await app.call('bookings:cancel', { requestId: newRequest(), id: cancelled.id, version: cancelled.version, reason: 'Called off' });
    await app.refuses('documents:preview', { kind: 'quotation', bookingId: cancelled.id }, 'INVALID_STATE');
    const empty = await make.draft(app, {});
    const nothing = await app.refuses('documents:preview', { kind: 'quotation', bookingId: empty.id }, 'INVALID_STATE');
    assert.match(nothing.message, /nothing to quote/);
    assert.equal((await app.call('bookings:get', { id: cancelled.id })).actions.quote, false);
    assert.equal((await app.call('bookings:get', { id: empty.id })).actions.quote, true);
    const draft = await make.draft(app, { rentals: [make.rental(itemId, 1)], rentalStart: '2026-12-20', rentalEnd: '2026-12-20', eventDate: '2026-12-20' });
    await app.call('settings:updateBusiness', { name: 'Test Catering', address: '1 Sample Road', phone: '', terms: 'Terms.' });
    const missing = await app.refuses('documents:preview', { kind: 'quotation', bookingId: draft.id }, 'BUSINESS_DETAILS_MISSING');
    assert.equal(missing.message, 'The quotation was not made. Add the phone number in Settings first.');
  });
});
