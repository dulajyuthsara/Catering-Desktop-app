import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createBackupManager, restoreBackup } from '../../src/main/backup/index.js';
import { createContext } from '../../src/main/context.js';
import { openDatabase } from '../../src/main/database/connection.js';
import { checkReconciliation, checkStructure, keyFigures } from '../../src/main/database/integrity.js';
import { migrate } from '../../src/main/database/migrator.js';
import { registerBackup } from '../../src/main/ipc/backup.ipc.js';
import { createRegistry } from '../../src/main/ipc/registry.js';
import { createSettingsService } from '../../src/main/services/settings.service.js';

/** Sri Lanka is UTC+05:30 all year. */
export const at = (date, time = '10:00') => new Date(`${date}T${time}:00+05:30`);

const offices = new Set();

export function makeFolder(t, purpose) {
  const folder = mkdtempSync(path.join(os.tmpdir(), `lakshitha-${purpose}-`));
  assert.ok(folder.startsWith(os.tmpdir()), 'Tests only ever use the temporary folder');
  t.after(() => {
    for (const office of offices) if (office.folder.startsWith(folder)) office.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  return folder;
}

export const pathsIn = (folder) => ({
  folder,
  databaseFile: path.join(folder, 'business.db'),
  markerFile: path.join(folder, 'installation.json'),
  backupsDir: path.join(folder, 'backups'),
  tempDir: path.join(folder, 'temp'),
});

/** A folder may hold names in both scripts and spaces, like a Windows account in Sri Lanka. */
export function makeDataFolder(t) {
  const folder = path.join(makeFolder(t, 'backup'), 'දත්ත folder');
  for (const part of ['', 'backups', 'temp']) mkdirSync(path.join(folder, part), { recursive: true });
  return folder;
}

/**
 * The records, the settings and the backup manager, wired like app/runtime.js, with a clock
 * and a timer that the test moves by hand. Only synthetic data in temporary folders.
 */
export function createOffice(t, { today = '2026-12-01', time = '10:00', folder = makeDataFolder(t), work, desktop = {}, setUp = true, drive = () => null } = {}) {
  const paths = pathsIn(folder);
  const log = [];
  const logger = Object.fromEntries(['info', 'warn', 'error'].map((level) => [level, (message, data) => log.push({ level, message, data })]));
  const office = {
    folder, paths, log, logger, clock: at(today, time), ticks: null, announcements: 0,

    open() {
      const db = openDatabase(paths.databaseFile, { mustExist: false });
      migrate(db, { now: () => office.clock, appVersion: '1.0.0' });
      const context = createContext({ db, clock: () => office.clock, workstation: 'test', onCommitted: () => office.manager.noteChange() });
      const services = { settings: createSettingsService(context), desktop };
      office.manager = createBackupManager({
        db, context, services, paths, appVersion: '1.0.0', logger, work,
        drive: drive({ folder, logger, clock: () => office.clock }),
        onChanged: () => { office.announcements += 1; },
        timers: { setInterval: (tick) => { office.ticks = tick; return tick; }, clearInterval: () => { office.ticks = null; } },
      });
      services.backup = office.manager;
      const registry = createRegistry({ logger });
      registerBackup(registry, services);
      context.setOperator('Nimal');
      Object.assign(office, { db, context, services, registry });
      return office;
    },

    close() {
      if (office.db?.open) office.db.close();
    },

    /** Minutes pass, and the program's timer fires every 30 seconds, as it does in reality. */
    async pass(minutes) {
      for (let step = 0; step < minutes * 2; step += 1) {
        office.clock = new Date(office.clock.getTime() + 30_000);
        await office.tick();
      }
    },

    async tick() {
      office.ticks?.();
      while (office.manager.status().running) await new Promise((resolve) => { setTimeout(resolve, 5); });
    },

    async call(channel, input) {
      const result = await office.registry.call(channel, input);
      assert.ok(result.ok, `${channel}: ${JSON.stringify(result.error)} ${JSON.stringify(log.at(-1))}`);
      return result.data;
    },

    /** One business change of 100.00, with its activity entry. */
    spend(amountCents = 10_000) {
      office.context.write(() => {
        const { text } = office.context.nextNumber('expense');
        office.context.sql(`INSERT INTO expenses (ref, type, category_id, amount_cents, entry_date, method, operator, created_at)
          VALUES (?, 'expense', 1, ?, ?, 'cash', 'Nimal', ?)`).run(text, amountCents, office.context.today(), office.context.timestamp());
        office.context.audit({ action: 'expense.recorded', entityType: 'expense', entityRef: text, summary: 'Recorded an expense' });
      });
    },

    /** An issued invoice with its booking and a payment. The customer has a Sinhala name. */
    bill(totalCents = 250_000) {
      const { context } = office;
      return context.write(() => {
        const now = context.timestamp();
        const day = context.today();
        const customer = context.nextNumber('customer').text;
        const customerId = context.sql(`INSERT INTO customers (ref, name, phone, search_key, name_key, phone_key, created_at, updated_at)
          VALUES (?, 'සමන් පෙරේරා', '000 000 0000', 'x', 'x', '0', ?, ?)`).run(customer, now, now).lastInsertRowid;
        const booking = context.nextNumber('booking').text;
        const bookingId = context.sql(`INSERT INTO bookings (ref, customer_id, status, event_name, event_date, transport_charge_cents,
          contract_total_cents, search_key, created_by, created_at, updated_at) VALUES (?, ?, 'confirmed', 'Sample event', ?, ?, ?, 'x', 'Nimal', ?, ?)`)
          .run(booking, customerId, day, totalCents, totalCents, now, now).lastInsertRowid;
        const invoice = context.nextNumber('invoice');
        const invoiceId = context.sql(`INSERT INTO invoices (sequence, number, booking_id, kind, booking_revision, issue_date, total_cents,
          snapshot_json, snapshot_sha256, template_version, operator, issued_at) VALUES (?, ?, ?, 'standard', 1, ?, ?, '{}', ?, 1, 'Nimal', ?)`)
          .run(invoice.sequence, invoice.text, bookingId, day, totalCents, '0'.repeat(64), now).lastInsertRowid;
        context.sql(`INSERT INTO invoice_lines (invoice_id, section, description, quantity, unit_cents, amount_cents, sort_order)
          VALUES (?, 'transport', 'Transport', 1, ?, ?, 1)`).run(invoiceId, totalCents, totalCents);
        context.sql(`INSERT INTO payments (ref, booking_id, type, amount_cents, entry_date, method, operator, created_at)
          VALUES (?, ?, 'payment', ?, ?, 'cash', 'Nimal', ?)`).run(context.nextNumber('payment').text, bookingId, totalCents, day, now);
        context.audit({ action: 'invoice.issued', entityType: 'invoice', entityRef: invoice.text, summary: `Issued ${invoice.text}` });
        return invoice.text;
      });
    },

    /** Stored like a logo. Random bytes do not compress, so the backup is really this large. */
    addPicture(size) {
      const bytes = randomBytes(size);
      const hash = createHash('sha256').update(bytes).digest('hex');
      office.db.prepare("INSERT INTO assets (hash, mime, bytes, created_at) VALUES (?, 'image/png', ?, ?)").run(hash, bytes, office.context.timestamp());
      return { hash, bytes };
    },

    /** Like app/runtime.js: stop, close, restore, open again. The records open in any case. */
    async restore(file, options = {}) {
      await office.manager.stop();
      office.close();
      try {
        return await restoreBackup({
          file, paths, appVersion: '1.0.0', now: () => office.clock, logger, operator: 'Kamala', ...options,
        });
      } finally {
        if (options.reopen !== false) office.open();
      }
    },

    figures: () => keyFigures(office.db),
    expenses: () => office.figures().counts.expenses,
    rows: () => office.db.prepare('SELECT * FROM backup_logs ORDER BY id').all(),
    backups: () => backupsIn(paths.backupsDir),
    fileOf: (name) => path.join(paths.backupsDir, name),
    reconcile() {
      assert.deepEqual(checkStructure(office.db), []);
      assert.deepEqual(checkReconciliation(office.db), []);
    },
  };
  offices.add(office);
  office.open();
  if (setUp && !office.services.settings.isSetUp()) {
    office.services.settings.completeSetup({
      business: { name: 'Test Catering' }, operators: [{ name: 'Nimal' }, { name: 'Kamala' }], preferences: {}, backup: {},
    });
  }
  return office;
}

export const backupsIn = (folder) => (existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.zip')).sort() : []);
