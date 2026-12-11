import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { backupEngine } from '../../src/main/app/backup-engine.js';
import { pathsIn, prepareFolders } from '../../src/main/app/paths.js';
import { openRecords } from '../../src/main/app/startup.js';
import { inspectBackup, restoreBackup } from '../../src/main/backup/index.js';
import { hasExpectedObjects } from '../../src/main/backup/checks.js';
import { createContext } from '../../src/main/context.js';
import { openDatabase } from '../../src/main/database/connection.js';
import { checkReconciliation, checkStructure, keyFigures } from '../../src/main/database/integrity.js';
import { latestVersion, loadMigrations, schemaVersion } from '../../src/main/database/migrator.js';
import { buildRegistry } from '../../src/main/ipc/index.js';
import { createBookingRepository } from '../../src/main/repositories/bookings.repo.js';
import { toRecord } from '../../src/main/repositories/query.js';
import { createRentalRepository } from '../../src/main/repositories/rentals.repo.js';
import { createReportRepository } from '../../src/main/repositories/reports.repo.js';
import { createServices } from '../../src/main/services/index.js';
import { at, createTestApp, make, newRequest } from '../helpers/test-app.js';

const TODAY = '2026-12-10';
const migrations = loadMigrations();
const [initial] = migrations;
const quiet = { info() {}, warn() {}, error() {} };

// --- Bookings in every state the view tells apart -------------------------------------------

const get = (app, id) => app.call('bookings:get', { id });
const version = async (app, id) => (await get(app, id)).version;
const prepare = async (app, id, stage) => app.call('bookings:setPreparation', { id, version: await version(app, id), stage, reason: '' });
const cancel = async (app, id) => app.call('bookings:cancel', { requestId: newRequest(), id, version: await version(app, id), reason: 'Called off' });

async function amend(app, id, changes) {
  const booking = await get(app, id);
  await app.call('bookings:amend', {
    id, version: booking.version, override: null,
    ...make.bookingInput({
      ...Object.fromEntries(Object.keys(make.bookingInput()).filter((key) => key in booking).map((key) => [key, booking[key]])),
      rentals: booking.rentals.filter((line) => line.quantity > 0)
        .map(({ itemId, quantity, unitPriceCents }) => ({ itemId, quantity, unitPriceCents })),
      sets: [],
      menus: booking.menus.map((menu) => ({
        name: menu.name, servings: menu.servings, notes: menu.notes, agreedPriceCents: null,
        items: menu.items.map(({ menuItemId, portions }) => ({ menuItemId, portions })),
      })),
      extras: booking.extras.map(({ description, amountCents }) => ({ description, amountCents })),
      ...changes,
    }),
  });
}

const preview = (app, bookingId, details = {}) => app.call('invoices:preview', { bookingId, ...details });
const issue = async (app, bookingId) => app.call('invoices:issue', {
  requestId: newRequest(), bookingId, fingerprint: (await preview(app, bookingId)).fingerprint,
});
const revise = async (app, invoice) => app.call('invoices:revise', {
  requestId: newRequest(), invoiceId: invoice.id, reason: 'Changed quantity',
  fingerprint: (await preview(app, invoice.bookingId, { replacesId: invoice.id })).fingerprint,
});
const supplement = async (app, invoice) => app.call('invoices:supplement', {
  requestId: newRequest(), invoiceId: invoice.id,
  fingerprint: (await preview(app, invoice.bookingId, { supplementsId: invoice.id })).fingerprint,
});
const charge = async (app, bookingId, itemId, quantity) => app.call('rentals:confirmLost', {
  requestId: newRequest(), bookingId, lineId: (await make.lineIds(app, bookingId)).get(itemId), missingId: null,
  quantity, decision: 'charge', reason: 'Not found',
});

/** Drafts, partial trips, preparation, invoices that were voided, revised or outdated, and cancellations with units out. */
async function addBookings(app) {
  const plates = await make.item(app, { openingQuantity: 500 });
  const chairs = await make.item(app, { openingQuantity: 500 });
  const food = await make.menuItem(app);
  const plate = () => [make.plate([food], 20)];

  await make.draft(app, { rentals: [make.rental(plates, 10)], rentalStart: TODAY, rentalEnd: TODAY, menus: plate() });
  await make.draft(app);

  const preparing = await make.booking(app, { items: [[plates, 5]], menus: plate() });
  await prepare(app, preparing.id, 'ingredients_ordered');
  await make.booking(app, { items: [[chairs, 5]], menus: plate(), from: '2026-12-20' });

  const partlyOut = await make.booking(app, { items: [[plates, 50], [chairs, 20]] });
  await make.dispatch(app, partlyOut.id, [[plates, 30]]);
  const partlyBack = await make.booking(app, { items: [[plates, 40]] });
  await make.dispatch(app, partlyBack.id, [[plates, 25]]);
  await make.dispatch(app, partlyBack.id, [[plates, 15]]);
  await make.collect(app, partlyBack.id, [[plates, 10, 2]]);
  const allOut = await make.booking(app, { items: [[chairs, 30]] });
  await make.dispatch(app, allOut.id, [[chairs, 30]]);
  await make.pay(app, allOut.id, 10_000);

  const done = await make.booking(app, { items: [[plates, 10]], menus: plate() });
  await make.dispatch(app, done.id, [[plates, 10]]);
  await prepare(app, done.id, 'served');
  await make.collect(app, done.id, [[plates, 10]]);
  await app.call('bookings:complete', { id: done.id, version: await version(app, done.id) });
  await issue(app, done.id);
  await make.pay(app, done.id, (await get(app, done.id)).outstandingCents + 5_000, { keepExtra: true });

  const changed = await make.booking(app, { items: [[chairs, 10]] });
  await issue(app, changed.id);
  await amend(app, changed.id, { rentals: [make.rental(chairs, 12)] });
  const revised = await make.booking(app, { items: [[chairs, 10]] });
  const first = await issue(app, revised.id);
  await amend(app, revised.id, { rentals: [make.rental(chairs, 14)] });
  await revise(app, { ...first, bookingId: revised.id });
  const voided = await make.booking(app, { items: [[chairs, 4]] });
  await app.call('invoices:void', { invoiceId: (await issue(app, voided.id)).id, reason: 'Wrong customer' });
  const charged = await make.booking(app, { items: [[plates, 8]] });
  await issue(app, charged.id);
  await make.dispatch(app, charged.id, [[plates, 8]]);
  await charge(app, charged.id, plates, 2);
  // A supplementary invoice refers to the first one, and does not replace it.
  const supplemented = await make.booking(app, { items: [[plates, 8]] });
  const billed = await issue(app, supplemented.id);
  await make.dispatch(app, supplemented.id, [[plates, 8]]);
  await charge(app, supplemented.id, plates, 1);
  await supplement(app, billed);

  const cancelledOut = await make.booking(app, { items: [[plates, 6]] });
  await make.dispatch(app, cancelledOut.id, [[plates, 6]]);
  await cancel(app, cancelledOut.id);
  const cancelledBack = await make.booking(app, { items: [[chairs, 10]] });
  await make.dispatch(app, cancelledBack.id, [[chairs, 10]]);
  await make.collect(app, cancelledBack.id, [[chairs, 4]]);
  await cancel(app, cancelledBack.id);
  await cancel(app, (await make.booking(app, { items: [[chairs, 3]] })).id);

  // A line taken off after its only trip was corrected to nothing stays, with quantity 0, for the trips.
  const emptied = await make.booking(app, { items: [[chairs, 5]], menus: plate() });
  const { tripId } = await make.dispatch(app, emptied.id, [[chairs, 5]]);
  await app.call('rentals:correctDispatch', {
    requestId: newRequest(), tripId, reason: 'Never left the store',
    lines: [{ lineId: (await make.lineIds(app, emptied.id)).get(chairs), quantity: 0 }],
  });
  await amend(app, emptied.id, { rentals: [], rentalStart: null, rentalEnd: null, dispatchDate: null, returnDate: null });
}

/** Everything the two views derive, booking by booking. */
const derived = (db) => ({
  operations: db.prepare('SELECT * FROM v_booking_operations ORDER BY booking_id').all(),
  balances: db.prepare('SELECT * FROM v_booking_balances ORDER BY booking_id').all(),
});

/** The view as 0001 created it, under another name and only for this connection. */
function createViewOf0001(db) {
  const text = /CREATE VIEW v_booking_operations AS[\s\S]*?FROM facts AS f;/.exec(initial.sql)[0];
  db.exec(text.replace('CREATE VIEW v_booking_operations', 'CREATE TEMP VIEW v1_booking_operations'));
}

const statuses = (rows, column) => [...new Set(rows.map((row) => row[column]))].sort();

/**
 * What this program's services read and write that a migration added, and how an older program
 * wrote the same rows without it. Each `unused` query counts rows that only this program could
 * have made; `remove` takes the objects away again, newest migration first.
 */
const LATER_OBJECTS = [
  // 0004 (ADR 0011): every line wholly booked singly, and no sets.
  {
    version: 4,
    unused: ['SELECT COUNT(*) AS n FROM booking_sets', 'SELECT COUNT(*) AS n FROM booking_items WHERE set_qty > 0'],
    remove: `DROP TABLE booking_set_items; DROP TABLE booking_sets; DROP TABLE equipment_set_items; DROP TABLE equipment_sets;
             ALTER TABLE booking_items DROP COLUMN set_qty;`,
  },
  // 0005 (PC-27): every discount an amount in rupees.
  {
    version: 5,
    unused: ['SELECT COUNT(*) AS n FROM bookings WHERE discount_bp IS NOT NULL'],
    remove: 'ALTER TABLE bookings DROP COLUMN discount_bp;',
  },
];

/**
 * Below the version of each entry in LATER_OBJECTS, its migration's objects are there only
 * while the records are written, are left unused, and are taken away again. Dropping them
 * restores the older file's schema text exactly, which `hasExpectedObjects` then checks.
 */
async function asOlderProgram(db, from, write) {
  const later = LATER_OBJECTS.filter((entry) => entry.version > from);
  for (const entry of later) db.exec(migrations[entry.version - 1].sql);
  await write();
  for (const entry of [...later].reverse()) {
    for (const query of entry.unused) assert.deepEqual(db.prepare(query).get(), { n: 0 }, query);
    db.exec(entry.remove);
  }
}

// --- Tests -------------------------------------------------------------------------------------

describe('0002: v_booking_operations read one booking at a time', () => {
  test('gives every booking exactly the columns and values of the 0001 view', async (t) => {
    const app = createTestApp(t, { today: TODAY });
    await addBookings(app);
    createViewOf0001(app.db);
    const now = app.db.prepare('SELECT * FROM v_booking_operations ORDER BY booking_id');
    const before = app.db.prepare('SELECT * FROM v1_booking_operations ORDER BY booking_id');
    assert.deepEqual(now.columns().map((column) => column.name), before.columns().map((column) => column.name));
    const rows = now.all();
    assert.deepEqual(rows, before.all());
    for (const [left, right] of [['v_booking_operations', 'v1_booking_operations'], ['v1_booking_operations', 'v_booking_operations']]) {
      assert.equal(app.db.prepare(`SELECT COUNT(*) AS n FROM (SELECT * FROM ${left} EXCEPT SELECT * FROM ${right})`).get().n, 0);
    }
    // The bookings really are varied, so the comparison covers every branch of every status.
    assert.deepEqual(statuses(rows, 'display_status'), ['cancelled', 'completed', 'confirmed', 'draft', 'in_progress']);
    assert.deepEqual(statuses(rows, 'rental_status'), ['closed', 'not_applicable', 'not_dispatched', 'out', 'partly_out', 'partly_returned']);
    assert.deepEqual(statuses(rows, 'invoice_status'), ['issued', 'not_issued', 'outdated', 'void']);
    assert.deepEqual(statuses(rows, 'catering_status'), ['not_applicable', 'pending', 'preparing', 'served']);
    assert.ok(app.db.prepare('SELECT 1 FROM booking_items WHERE quantity = 0').get(), 'a line with quantity 0 is among them');
    app.reconcile();
  });

  test('the shorter list and count queries give what the full ones give', async (t) => {
    const app = createTestApp(t, { today: TODAY });
    await addBookings(app);
    // Customer totals for one page only, against totals read for every customer.
    const everyone = new Map((await app.call('customers:list', { sort: 'owed', pageSize: 100, status: 'all' })).rows.map((row) => [row.id, row]));
    for (const filter of [{}, { pageSize: 5, page: 2 }, { search: 'customer' }, { sort: 'name', direction: 'desc' }]) {
      const page = await app.call('customers:list', filter);
      assert.equal(page.total, (await app.call('customers:list', { ...filter, sort: 'owed' })).total, JSON.stringify(filter));
      for (const row of page.rows) assert.deepEqual(row, everyone.get(row.id), JSON.stringify(filter));
      for (const row of page.rows) assert.deepEqual(await app.call('customers:get', { id: row.id }), { ...row, canDelete: false });
    }
    assert.ok([...everyone.values()].some((row) => row.owedCents > 0 && row.outQty > 0), 'the totals are not all zero');
    // A sort by totals counts the customers alone, including one with no bookings and so no totals.
    await make.customer(app);
    const customers = app.db.prepare('SELECT COUNT(*) AS n FROM customers').get().n;
    for (const sort of ['owed', 'bookings', 'lastEvent']) {
      const sorted = await app.call('customers:list', { sort, status: 'all', pageSize: 100 });
      assert.deepEqual([sorted.total, sorted.rows.length], [customers, customers], sort);
    }
    const owing = await app.call('customers:list', { owes: true, status: 'all', pageSize: 100 });
    assert.deepEqual([owing.total, owing.rows.length], Array(2).fill([...everyone.values()].filter((row) => row.owedCents > 0).length));
    // Invoice counts, against the totals of the same two filters of the bookings list.
    const counts = await app.call('invoices:counts');
    assert.equal(counts.ready, (await app.call('bookings:list', { view: 'ready' })).total);
    assert.equal(counts.outdated, (await app.call('bookings:list', { invoice: 'outdated' })).total);
    assert.deepEqual([counts.outdated, counts.void], [2, 2]);
  });
});

describe('0003: the invoice that replaced an invoice is found through invoices_by_related', () => {
  const VIEWS = ['all', 'issued', 'void'];
  const plan = (db, text) => db.prepare(`EXPLAIN QUERY PLAN ${text}`).all({ limit: 100, offset: 0 }).map((row) => row.detail);

  test('invoices:list uses the index, and lists the same invoices with and without it', async (t) => {
    const app = createTestApp(t, { today: TODAY });
    await addBookings(app);
    app.restart(); // A new connection prepares every statement again, so the spy below sees the list query.
    const prepared = t.mock.method(app.db, 'prepare');
    const read = async () => ({
      lists: await Promise.all(VIEWS.map((view) => app.call('invoices:list', { view, pageSize: 100 }))),
      invoices: await Promise.all(app.db.prepare('SELECT id FROM invoices ORDER BY id').all()
        .map(({ id }) => app.call('invoices:get', { id }))),
    });
    const indexed = await read();
    const text = prepared.mock.calls.map((call) => call.arguments[0])
      .find((sql) => sql.includes('replaced_by_number') && sql.includes('LIMIT :limit'));
    assert.ok(text, 'the spy saw the list query');
    assert.ok(plan(app.db, text).some((detail) => /^SEARCH r USING INDEX invoices_by_related \(related_invoice_id=\?\)/.test(detail)),
      plan(app.db, text).join('\n'));

    // The fixture has a replaced invoice and a supplemented one: only the first counts as replaced.
    const [all] = indexed.lists;
    const byNumber = new Map(all.rows.map((row) => [row.number, row]));
    const replaced = all.rows.filter((row) => row.replacedByNumber !== null);
    assert.equal(replaced.length, 1);
    assert.equal(byNumber.get(replaced[0].replacedByNumber).relatedNumber, replaced[0].number);
    const supplementary = all.rows.find((row) => row.kind === 'supplementary');
    assert.equal(byNumber.get(supplementary.relatedNumber).replacedByNumber, null);
    assert.equal(all.total, all.rows.length);

    // The same reads with the index gone, which only this temporary file ever loses.
    app.db.exec('DROP INDEX invoices_by_related');
    assert.ok(!plan(app.db, text).some((detail) => detail.includes('invoices_by_related')));
    assert.deepEqual(await read(), indexed);
  });
});

describe('0005: bookings.discount_bp records a percentage discount (PC-27)', () => {
  const NOW = '2026-12-10T04:30:00.000Z';
  /** The header the repository writes, as the service builds it, from a stored booking. */
  const headerOf = (booking) => ({
    ...booking, transportRequired: booking.transportRequired ? 1 : 0, searchKey: booking.ref.toLowerCase(),
    revisionStep: 0, now: NOW,
  });

  test('holds NULL or 1 to 10000 basis points, and nothing else', async (t) => {
    const app = createTestApp(t, { today: TODAY });
    const { id } = await make.draft(app);
    const set = app.db.prepare('UPDATE bookings SET discount_bp = ? WHERE id = ?');
    for (const bad of [0, -1, 10_001]) assert.throws(() => set.run(bad, id), /CHECK constraint failed/, String(bad));
    for (const bad of [1.5, '10%']) assert.throws(() => set.run(bad, id), /cannot store/, String(bad));
    for (const good of [1, 1_000, 10_000, null]) {
      assert.equal(set.run(good, id).changes, 1);
      assert.equal(app.db.prepare('SELECT discount_bp FROM bookings WHERE id = ?').get(id).discount_bp, good);
    }
    app.reconcile();
  });

  test('the repository reads and writes it with the header, and writes NULL when the caller leaves it out', async (t) => {
    const app = createTestApp(t, { today: TODAY });
    const repo = createBookingRepository(app.context);
    const { id } = await make.draft(app);
    assert.equal(repo.find(id).discountBp, null, 'a booking saved without a percentage');

    const stored = repo.find(id);
    assert.equal(repo.update({ ...headerOf(stored), discountBp: 1_000 }), 1);
    assert.equal(repo.find(id).discountBp, 1_000);
    const { discountBp: _percent, ...withoutPercent } = headerOf(repo.find(id));
    assert.equal(repo.update(withoutPercent), 1);
    assert.equal(repo.find(id).discountBp, null);
    assert.equal(repo.update({ ...headerOf(repo.find(id)), discountBp: undefined }), 1, 'undefined counts as left out');
    assert.equal(repo.find(id).discountBp, null);

    const copy = { ...headerOf(stored), ref: `${stored.ref}-COPY`, operator: 'Nimal' };
    const percent = repo.insert({ ...copy, discountBp: 2_500 });
    assert.equal(repo.find(percent).discountBp, 2_500);
    const { discountBp: _none, ...plain } = { ...copy, ref: `${stored.ref}-PLAIN` };
    assert.equal(repo.find(repo.insert(plain)).discountBp, null);
    // A stale version changes nothing, the percentage included.
    assert.equal(repo.update({ ...headerOf(stored), discountBp: 500 }), 0);
    assert.equal(repo.find(id).discountBp, null);
  });
});

describe('dashboard and board counts read the view once for every booking', () => {
  // The queries as they were before the MATERIALIZED change, joined to the view itself.
  const TODAY_COUNTS = `SELECT IFNULL(SUM(b.status IN ('confirmed', 'completed') AND b.event_date = :today), 0) AS events_today,
      MIN(iif(b.status = 'confirmed' AND b.event_date = :today, b.required_time, NULL)) AS first_time_today,
      IFNULL(SUM(b.status = 'confirmed' AND b.event_date BETWEEN :today AND :until), 0) AS upcoming,
      IFNULL(SUM(b.status = 'confirmed'), 0) AS confirmed,
      IFNULL(SUM(o.out_qty), 0) AS out_units, IFNULL(SUM(o.out_qty > 0), 0) AS out_bookings,
      IFNULL(SUM(iif(b.return_date = :today, o.out_qty, 0)), 0) AS due_units,
      IFNULL(SUM(o.out_qty > 0 AND b.return_date = :today), 0) AS due_bookings,
      IFNULL(SUM(iif(b.return_date < :today, o.out_qty, 0)), 0) AS overdue_units,
      IFNULL(SUM(o.out_qty > 0 AND b.return_date < :today), 0) AS overdue_bookings,
      IFNULL(SUM(b.status = 'confirmed' AND o.remaining_qty > 0 AND b.dispatch_date <= :today), 0) AS dispatch_bookings
    FROM bookings AS b JOIN v_booking_operations AS o ON o.booking_id = b.id`;
  const BOARD_COUNTS = `SELECT IFNULL(SUM(b.status = 'confirmed' AND o.remaining_qty > 0 AND b.dispatch_date <= :today), 0) AS dispatch_today,
      IFNULL(SUM(b.status = 'confirmed' AND o.remaining_qty > 0 AND b.dispatch_date <= :until), 0) AS dispatch_week,
      IFNULL(SUM(b.status = 'confirmed' AND o.remaining_qty > 0), 0) AS dispatch_all,
      IFNULL(SUM(o.out_qty > 0 AND b.return_date = :today), 0) AS return_today,
      IFNULL(SUM(o.out_qty > 0 AND b.return_date < :today), 0) AS return_overdue,
      IFNULL(SUM(o.out_qty > 0 AND b.return_date BETWEEN :today AND :until), 0) AS return_week,
      IFNULL(SUM(o.out_qty > 0), 0) AS return_all
    FROM bookings AS b JOIN v_booking_operations AS o ON o.booking_id = b.id`;

  test('todayCounts and boardCounts give what the queries joined to the view gave, on every day around the trips', async (t) => {
    const app = createTestApp(t, { today: TODAY });
    await addBookings(app);
    const reports = createReportRepository(app.context);
    const rentals = createRentalRepository(app.context);
    const seen = new Set();
    for (const today of ['2026-12-01', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-20', '2026-12-21', '2027-02-01']) {
      app.travel(today);
      for (const until of [today, '2026-12-17', '2026-12-31']) {
        const params = { today, until };
        const now = { ...reports.todayCounts({ until }), ...rentals.boardCounts({ until }) };
        const before = { ...toRecord(app.db.prepare(TODAY_COUNTS).get(params)), ...toRecord(app.db.prepare(BOARD_COUNTS).get(params)) };
        assert.deepEqual(now, before, JSON.stringify(params));
        for (const [name, value] of Object.entries(now)) if (value) seen.add(name);
      }
    }
    // Every figure is something other than zero on at least one of those days.
    assert.deepEqual([...seen].sort(), Object.keys({ ...reports.todayCounts({ until: TODAY }), ...rentals.boardCounts({ until: TODAY }) }).sort());
  });
});

describe('upgrading older records (S-04, S-09)', () => {
  /** The program's own services on an open database, as app/runtime.js wires them. */
  function office(db) {
    const context = createContext({ db, clock: () => at(TODAY), workstation: 'test' });
    const services = createServices(context);
    services.desktop = {};
    const registry = buildRegistry({ services, logger: quiet });
    return {
      db, context,
      async call(channel, input) {
        const result = await registry.call(channel, input);
        assert.ok(result.ok, `${channel}: ${JSON.stringify(result.error)}`);
        return result.data;
      },
      setUp() {
        services.settings.completeSetup({
          business: { name: 'Test Catering', address: '1 Sample Road, Testville', phone: '011 000 0000', terms: 'Sample terms.' },
          operators: [{ name: 'Nimal' }], preferences: {}, backup: {},
        });
        services.operators.select({ operatorId: 1 });
      },
    };
  }

  // Every older version a client file can be at, with what a program of that version created.
  for (const from of migrations.slice(0, -1).map((migration) => migration.version)) {
    test(`version ${from} records are backed up first, migrated with every figure unchanged, and that backup restores at the latest version`, async (t) => {
      await upgradeFrom(t, from);
    });
  }

  async function upgradeFrom(t, from) {
    const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-migrations-'));
    assert.ok(folder.startsWith(os.tmpdir()), 'Tests only ever use the temporary folder');
    const paths = pathsIn(folder);
    prepareFolders(paths);
    const open = [];
    t.after(() => {
      for (const db of open) if (db.open) db.close();
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    });
    const start = async (options) => {
      const result = await openRecords({ paths, appVersion: '1.0.0', clock: () => at(TODAY), logger: quiet, engine: backupEngine, ...options });
      assert.equal(result.mode, 'ready', JSON.stringify(result.problem));
      open.push(result.db);
      return result.db;
    };

    // A program that only knows the first `from` migrations creates the records and is used for a while.
    const old = await start({ migrations: migrations.slice(0, from) });
    const app = office(old);
    await asOlderProgram(old, from, async () => {
      app.setUp();
      await addBookings(app);
      // Every older version could store a discount only as an amount in rupees.
      await make.booking(app, { items: [[await make.item(app), 6]], discountCents: 2_000, discountReason: 'Regular customer' });
    });
    assert.equal(schemaVersion(old), from);
    assert.equal(hasExpectedObjects(old, migrations, from), true);
    const before = { ...derived(old), figures: keyFigures(old) };
    const bookingsBefore = old.prepare('SELECT * FROM bookings ORDER BY id').all();
    assert.ok(bookingsBefore.some((row) => row.discount_cents > 0), 'an amount discount is among them');
    old.close();
    /** Every booking column as it was, and 0005's percentage left empty: each discount stays an amount (PC-27). */
    const sameBookings = (db) => {
      const rows = db.prepare('SELECT * FROM bookings ORDER BY id').all();
      assert.deepEqual(rows.map(({ discount_bp: percent }) => percent), rows.map(() => null));
      assert.deepEqual(rows.map(({ discount_bp: _percent, ...row }) => row), bookingsBefore);
    };

    // This program makes a verified backup of the older file first, then migrates.
    const db = await start({});
    assert.equal(schemaVersion(db), latestVersion());
    assert.deepEqual(derived(db), { operations: before.operations, balances: before.balances });
    assert.deepEqual(keyFigures(db), { ...before.figures, counts: { ...before.figures.counts, activity_logs: before.figures.counts.activity_logs + 1 } });
    assert.deepEqual([checkStructure(db), checkReconciliation(db)], [[], []]);
    assert.equal(hasExpectedObjects(db, migrations, latestVersion()), true, 'an upgraded file has exactly the objects of a new one');
    sameBookings(db);
    assert.equal(db.prepare("SELECT action FROM activity_logs ORDER BY id DESC LIMIT 1").get().action, 'system.upgraded');
    db.close();

    const [name] = readdirSync(paths.backupsDir).filter((file) => file.endsWith('.zip'));
    const file = path.join(paths.backupsDir, name);
    const inspection = await inspectBackup(file, { tempDir: paths.tempDir });
    assert.deepEqual([inspection.restorable, inspection.schemaVersion, inspection.trigger], [true, from, 'pre_migration']);

    // Restoring that older backup brings it to the latest version, with the same bookings and money.
    const result = await restoreBackup({ file, paths, appVersion: '1.0.0', now: () => at('2026-12-11'), logger: quiet, operator: 'Nimal' });
    assert.deepEqual(result.migrations, migrations.slice(from).map((migration) => migration.version));
    const restored = openDatabase(paths.databaseFile);
    open.push(restored);
    assert.equal(schemaVersion(restored), latestVersion());
    assert.deepEqual(derived(restored), { operations: before.operations, balances: before.balances });
    assert.deepEqual([checkStructure(restored), checkReconciliation(restored)], [[], []]);
    assert.equal(hasExpectedObjects(restored, migrations, latestVersion()), true);
    sameBookings(restored);
  }
});
