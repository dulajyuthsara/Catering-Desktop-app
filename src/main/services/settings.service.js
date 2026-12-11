import { createHash } from 'node:crypto';
import { APP_NAME, DEFAULT_EXPENSE_CATEGORIES } from '../../shared/constants.js';
import { searchKey } from '../../shared/text.js';
import { AppError, validationError } from '../domain/errors.js';
import { createSettingsRepository } from '../repositories/settings.repo.js';

/**
 * Settings by section. Business details start empty on purpose: nothing about the
 * client is invented (PC-10, PC-11), and invoices cannot be issued until they are filled.
 */
const DEFAULTS = {
  business: { name: 'Lakshitha Catering Service', address: '', phone: '', terms: '', logoHash: null },
  preferences: {
    currencySymbol: 'LKR',
    reminderDaysBefore: 1, // PC-13
    notificationsEnabled: true,
    notificationTime: '08:00',
    lowStockAlerts: true,
    missingDeadlineDays: 1, // Q13, PC-21
    printerName: '',
  },
  backup: {
    syncedFolder: '', // PC-16
    dailyTime: '17:00',
    quietMinutes: 2,
    maxDelayMinutes: 15,
    // PC-17
    keepRecent: 10,
    keepDaily: 14,
    keepWeekly: 8,
    keepMonthly: 12,
  },
  security: { signInRequired: false, recoveryHash: null }, // PC-15
  setup: { completedAt: null },
};

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

/** Accepts a logo by its content. SVG is refused because it can carry script. */
export function imageType(bytes) {
  if (bytes.length > 24 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
}

export function createSettingsService(context) {
  const settings = createSettingsRepository(context);

  const section = (key) => ({ ...DEFAULTS[key], ...settings.read(key) });

  const service = {
    section,

    /** What the interface may see. The recovery hash stays in the main process. */
    get() {
      const { recoveryHash: _recoveryHash, ...security } = section('security');
      const { prefix, padding, lastValue } = settings.sequence('invoice');
      return {
        business: section('business'),
        preferences: section('preferences'),
        backup: section('backup'),
        security,
        invoiceNumbering: {
          prefix, padding, lastValue,
          nextNumber: `${prefix}${String(lastValue + 1).padStart(padding, '0')}`,
        },
      };
    },

    update(key, changes, { summary = `Changed the ${key} settings` } = {}) {
      return context.write(() => {
        const operator = context.requireOperator();
        const before = section(key);
        const after = { ...before, ...changes };
        settings.write(key, after, operator);
        // The recovery code stays out of the log. A new logo is logged, so the change is backed up and can be traced.
        const changed = Object.keys(changes).filter((field) => before[field] !== after[field] && field !== 'recoveryHash');
        if (changed.length > 0) {
          context.audit({
            action: 'settings.changed', entityType: 'settings', entityRef: key, summary,
            before: Object.fromEntries(changed.map((field) => [field, before[field]])),
            after: Object.fromEntries(changed.map((field) => [field, after[field]])),
          });
        }
        return service.get();
      });
    },

    /** Invoices keep the hash, so an old bill still prints the old logo (F-04). */
    setLogo(bytes) {
      const mime = imageType(bytes);
      if (!mime) throw validationError('Choose a PNG or JPEG picture for the logo.');
      if (bytes.length > MAX_LOGO_BYTES) throw validationError('The logo file is larger than 2 MB. Choose a smaller picture.');
      return context.write(() => {
        const hash = createHash('sha256').update(bytes).digest('hex');
        settings.saveAsset({ hash, mime, bytes });
        return service.update('business', { logoHash: hash }, { summary: 'Changed the business logo' });
      });
    },

    removeLogo: () => service.update('business', { logoHash: null }, { summary: 'Removed the business logo' }),

    findAsset: (hash) => settings.findAsset(hash),

    /** Q8. Numbers only move forward, so an issued number is never repeated (F-03). */
    setInvoiceNumbering({ prefix, nextNumber }) {
      return context.write(() => {
        context.requireOperator();
        const before = settings.sequence('invoice');
        if (nextNumber <= before.lastValue) {
          throw validationError(
            `Invoice ${before.lastValue} is already used, so the next number must be ${before.lastValue + 1} or higher.`,
            { nextNumber: `Use ${before.lastValue + 1} or higher` },
          );
        }
        settings.setPrefix('invoice', prefix);
        settings.moveSequence('invoice', nextNumber - 1);
        context.audit({
          action: 'settings.invoice_numbering', entityType: 'settings', entityRef: 'invoice',
          summary: `Set the next invoice to ${prefix}${String(nextNumber).padStart(before.padding, '0')}`,
          before: { prefix: before.prefix, lastValue: before.lastValue }, after: { prefix, lastValue: nextNumber - 1 },
        });
        return service.get();
      });
    },

    isSetUp: () => section('setup').completedAt !== null,

    /** First run. Creates the operators and the nine expense categories the client named (Q23). */
    completeSetup({ business, operators, preferences, backup }) {
      return context.write(() => {
        if (service.isSetUp()) throw new AppError('INVALID_STATE', 'The program is already set up.');
        const names = operators.map((operator) => operator.name);
        if (new Set(names.map((name) => name.toLowerCase())).size !== names.length) {
          throw validationError('Two people have the same name. Add an initial so records can be told apart.');
        }
        for (const name of names) settings.insertOperator({ name });
        context.setOperator(names[0]);
        settings.write('business', { ...section('business'), ...business }, names[0]);
        settings.write('preferences', { ...section('preferences'), ...preferences }, names[0]);
        settings.write('backup', { ...section('backup'), ...backup }, names[0]);
        const now = context.timestamp();
        for (const name of DEFAULT_EXPENSE_CATEGORIES) {
          context.sql(`INSERT INTO expense_categories (name, search_key, created_at, updated_at)
                       VALUES (?, ?, ?, ?)`).run(name, searchKey(name), now, now);
        }
        settings.write('setup', { completedAt: now }, names[0]);
        context.audit({
          action: 'system.setup', entityType: 'settings', entityRef: 'setup', summary: `${APP_NAME} was set up`,
        });
        return service.get();
      });
    },
  };
  return service;
}
