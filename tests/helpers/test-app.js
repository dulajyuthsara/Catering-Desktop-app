import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createContext } from '../../src/main/context.js';
import { openDatabase } from '../../src/main/database/connection.js';
import { checkReconciliation, checkStructure } from '../../src/main/database/integrity.js';
import { migrate } from '../../src/main/database/migrator.js';
import { buildRegistry } from '../../src/main/ipc/index.js';
import { createServices } from '../../src/main/services/index.js';

/**
 * The real application core on a real database file in a temporary folder, without a
 * window. Tests call the same validated registry as the interface. The clock is fixed.
 */
export function createTestApp(t, { today = '2026-12-01', setUp = true, desktop = {} } = {}) {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-test-'));
  assert.ok(directory.startsWith(os.tmpdir()), 'Tests only ever use the temporary folder');
  const file = path.join(directory, 'business.db');
  const errors = [];
  const logger = { info() {}, warn() {}, error: (message, data) => errors.push({ message, data }) };
  let clock = at(today);
  let commits = 0;
  let db;
  let context;
  let services;
  let registry;

  function open() {
    db = openDatabase(file, { mustExist: false });
    migrate(db, { now: () => clock, appVersion: 'test' });
    context = createContext({ db, clock: () => clock, workstation: 'test', onCommitted: () => { commits += 1; } });
    services = createServices(context);
    services.desktop = desktop;
    registry = buildRegistry({ services, logger });
  }

  open();
  if (setUp) {
    services.settings.completeSetup({
      business: { name: 'Test Catering', address: '1 Sample Road, Testville', phone: '011 000 0000', terms: 'Sample terms.' },
      operators: [{ name: 'Nimal' }, { name: 'Kamala' }], preferences: {}, backup: {},
    });
    services.operators.select({ operatorId: 1 });
  }

  const app = {
    directory,
    file,
    errors,
    get db() { return db; },
    get context() { return context; },
    get services() { return services; },
    get registry() { return registry; },
    get commits() { return commits; },

    /** Moves the clock: a date, or a date and a Colombo time. */
    travel(date, time = '10:00') {
      clock = at(date, time);
    },

    /** Calls an operation and returns its data, or fails the test. */
    async call(channel, input) {
      const result = await registry.call(channel, input);
      assert.ok(result.ok, `${channel} failed: ${JSON.stringify(result.error)} ${errors.at(-1)?.data?.stack ?? ''}`);
      return result.data;
    },

    /** Expects a refusal with this code and proves that no business table changed. */
    async refuses(channel, input, code) {
      const before = app.fingerprint();
      const result = await registry.call(channel, input);
      assert.equal(result.ok, false, `${channel} should have been refused`);
      assert.equal(result.error.code, code, `${channel}: ${JSON.stringify(result.error)} ${errors.at(-1)?.data?.stack ?? ''}`);
      assert.equal(app.fingerprint(), before, `${channel} changed data although it was refused`);
      return result.error;
    },

    /** Every row of every table, so "nothing changed" means exactly that. */
    fingerprint() {
      const tables = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
      return JSON.stringify(tables.map(({ name }) => [name, db.prepare(`SELECT * FROM "${name}"`).all()]));
    },

    /** Closes and opens the database again, like quitting and starting the program. */
    restart() {
      const operator = services.operators.current();
      db.close();
      open();
      if (operator && !services.operators.signInRequired()) services.operators.select({ operatorId: operator.id });
    },

    reconcile() {
      assert.deepEqual(checkStructure(db), []);
      assert.deepEqual(checkReconciliation(db), []);
    },

    stock(itemId) {
      const row = db.prepare('SELECT on_hand_qty, damaged_qty, out_qty, owned_qty FROM items WHERE id = ?').get(itemId);
      return { onHand: row.on_hand_qty, damaged: row.damaged_qty, out: row.out_qty, owned: row.owned_qty };
    },

    async balance(bookingId) {
      const booking = await app.call('bookings:get', { id: bookingId });
      return { outstanding: booking.outstandingCents, received: booking.receivedCents, credits: booking.creditsCents, status: booking.paymentStatus };
    },

    lastAudit: () => db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 1').get(),
  };

  t.after(() => {
    if (db.open) db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  return app;
}

/** An instant given as a Colombo date and time. Sri Lanka is UTC+05:30 all year. */
export const at = (date, time = '10:00') => new Date(`${date}T${time}:00+05:30`);

export const newRequest = () => randomUUID();

let counter = 0;
const unique = () => { counter += 1; return counter; };

/** Synthetic records with unremarkable defaults. Override only what a test is about. */
export const make = {
  async itemCategory(app, nameEn = `Category ${unique()}`) {
    return (await app.call('itemCategories:create', { requestId: newRequest(), nameEn, nameSi: '', description: '' })).id;
  },

  async item(app, { categoryId, openingQuantity = 200, ...details } = {}) {
    const number = unique();
    return (await app.call('items:create', {
      requestId: newRequest(), code: `T-${number}`, nameEn: `Plate ${number}`, nameSi: '', description: '',
      categoryId: categoryId ?? await make.itemCategory(app),
      rentalPriceCents: 2_500, replacementPriceCents: 45_000, lowStockThreshold: null, openingQuantity, ...details,
    })).id;
  },

  async menuItem(app, { categoryId, ...details } = {}) {
    const number = unique();
    const category = categoryId ?? (await app.call('menuCategories:create', {
      requestId: newRequest(), nameEn: `Food category ${number}`, nameSi: '', description: '',
    })).id;
    return (await app.call('menuItems:create', {
      requestId: newRequest(), code: `F-${number}`, nameEn: `Rice ${number}`, nameSi: '', description: '', categoryId: category,
      servingUnit: 'portion', sellingPriceCents: 25_000, costCents: 15_000, notes: '', ...details,
    })).id;
  },

  async customer(app, details = {}) {
    const number = unique();
    return (await app.call('customers:create', {
      requestId: newRequest(), name: `Customer ${number}`, phone: `077 000 ${String(number).padStart(4, '0')}`, phoneAlt: '',
      address: '', email: '', notes: '', ...details,
    })).id;
  },

  /** What the editor sends. Equipment is booked for the event day unless the test says otherwise. */
  bookingInput: (details = {}) => ({
    customerId: null, eventName: 'Test event', eventDate: '2026-12-10', requiredTime: '11:00', venue: '', guestCount: null,
    transportRequired: false, transportNote: '', instructions: '', cateringInstructions: '',
    rentalStart: null, rentalEnd: null, dispatchDate: null, returnDate: null,
    rentals: [], sets: [], menus: [], extras: [], transportChargeCents: 0, discountCents: 0, discountBp: null, discountReason: '', ...details,
  }),

  rental: (itemId, quantity, unitPriceCents = null) => ({ itemId, quantity, unitPriceCents }),
  plate: (items, servings, details = {}) => ({
    name: 'Lunch plate', servings, agreedPriceCents: null, notes: '',
    items: items.map((menuItemId) => ({ menuItemId, portions: 1 })), ...details,
  }),

  async draft(app, details = {}) {
    const input = make.bookingInput({ customerId: details.customerId ?? await make.customer(app), ...details });
    return app.call('bookings:saveDraft', { requestId: newRequest(), ...input });
  },

  /** A confirmed booking. `items` is a shorthand: `[[itemId, quantity], ...]` from `from` to `to`. */
  async booking(app, { items = [], from = '2026-12-10', to = from, override = null, ...details } = {}) {
    const rentals = items.map(([itemId, quantity]) => make.rental(itemId, quantity));
    const draft = await make.draft(app, {
      rentals, ...(rentals.length > 0 ? { rentalStart: from, rentalEnd: to, eventDate: from } : {}), ...details,
    });
    return app.call('bookings:confirm', { id: draft.id, version: draft.version, override });
  },

  /** Trip lines by item instead of by line number. */
  async lineIds(app, bookingId) {
    const { lines } = await app.call('rentals:worksheet', { bookingId });
    return new Map(lines.map((line) => [line.itemId, line.id]));
  },

  async dispatchInput(app, bookingId, quantities, details = {}) {
    const ids = await make.lineIds(app, bookingId);
    return {
      requestId: newRequest(), bookingId, tripDate: app.context.today(), tripTime: null, responsiblePerson: '', vehicle: '', notes: '',
      lines: quantities.map(([itemId, quantity]) => ({ lineId: ids.get(itemId), quantity })), ...details,
    };
  },

  async returnInput(app, bookingId, quantities, details = {}) {
    const ids = await make.lineIds(app, bookingId);
    return {
      requestId: newRequest(), bookingId, tripDate: app.context.today(), tripTime: null, responsiblePerson: '', vehicle: '', notes: '',
      isFinalCollection: false, deadlineOn: null,
      lines: quantities.map(([itemId, goodQty, damagedQty = 0]) => ({ lineId: ids.get(itemId), goodQty, damagedQty })), ...details,
    };
  },

  /**
   * PC-27: since the client's answer of 2026-12-11 there is no way to reduce a confirmed price, but
   * reductions recorded before it still count. Written the way the removed operation wrote them.
   */
  olderPriceCredit(app, bookingId, amountCents, reason = 'Agreed') {
    app.context.write(() => app.db.prepare(`INSERT INTO booking_adjustments (ref, booking_id, type, amount_cents, description, unit_cents, reason, entry_date, operator, created_at)
      VALUES (?, ?, 'price_credit', ?, 'Price reduction', ?, ?, ?, 'Test', ?)`)
      .run(app.context.nextNumber('adjustment').text, bookingId, amountCents, amountCents, reason, app.context.today(), app.context.timestamp()));
  },

  dispatch: async (app, ...args) => app.call('rentals:recordDispatch', await make.dispatchInput(app, ...args)),
  collect: async (app, ...args) => app.call('rentals:recordReturn', await make.returnInput(app, ...args)),

  payment: (app, bookingId, amountCents, details = {}) => ({
    requestId: newRequest(), bookingId, amountCents, entryDate: app.context.today(), method: 'cash', reference: '', notes: '',
    chequeNumber: '', chequeBank: '', ...details,
  }),
  pay: (app, ...args) => app.call('payments:record', make.payment(app, ...args)),
};
