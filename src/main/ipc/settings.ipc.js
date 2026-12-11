import { LIMITS } from '../../shared/constants.js';
import { backupToken, clockTime, id, line, nothing, optionalLine, optionalText, strict, z } from './fields.js';

const operatorName = line('Enter a name', 60);
const password = z.string().min(1, 'Enter the password').max(200);

const business = {
  name: line('Enter the business name', LIMITS.name),
  address: optionalText(LIMITS.address),
  phone: optionalLine(LIMITS.phone * 3),
  terms: optionalText(LIMITS.terms),
};

const preferences = {
  currencySymbol: line('Enter a currency label', 6),
  reminderDaysBefore: z.int().min(0).max(14),
  notificationsEnabled: z.boolean(),
  notificationTime: clockTime,
  lowStockAlerts: z.boolean(),
  missingDeadlineDays: z.int().min(1).max(30),
  printerName: optionalLine(200),
};

const backup = {
  dailyTime: clockTime,
  quietMinutes: z.int().min(1).max(60),
  maxDelayMinutes: z.int().min(5).max(240),
  keepRecent: z.int().min(3).max(100),
  keepDaily: z.int().min(3).max(365),
  keepWeekly: z.int().min(0).max(104),
  keepMonthly: z.int().min(0).max(120),
};

/**
 * File and folder choices are made by the main process. The renderer never sends a path,
 * so `chooseLogo` and the backup folder methods live with the desktop adapters.
 */
export function registerSettings({ define }, { settings, operators, desktop }) {
  define('settings:get', nothing, () => settings.get());
  define('settings:updateBusiness', strict(business), (input) => settings.update('business', input, { summary: 'Changed the business details' }));
  define('settings:updatePreferences', strict(preferences).partial(), (input) => settings.update('preferences', input, { summary: 'Changed the preferences' }));
  define('settings:updateBackup', strict(backup).partial(), (input) => settings.update('backup', input, { summary: 'Changed the backup settings' }));
  define('settings:setInvoiceNumbering', strict({
    prefix: z.string().regex(/^[A-Z0-9][A-Z0-9/-]{0,9}$/, 'Use capital letters, numbers and dashes, such as INV-'),
    nextNumber: z.int().min(1).max(999_999_999),
  }), (input) => settings.setInvoiceNumbering(input));
  define('settings:chooseLogo', nothing, () => desktop.chooseLogo());
  define('settings:removeLogo', nothing, () => settings.removeLogo());
  define('settings:printers', nothing, () => desktop.listPrinters());

  define('setup:chooseLogo', nothing, () => desktop.chooseSetupLogo(), { open: true });
  define('setup:chooseSyncedFolder', nothing, () => desktop.chooseSetupFolder(), { open: true });
  define('setup:chooseBackup', nothing, () => desktop.chooseSetupBackup(), { open: true });
  define('setup:restore', strict({ token: backupToken, confirmation: z.literal('RESTORE', 'Type RESTORE to continue') }),
    (input) => desktop.restoreSetupBackup(input), { open: true });
  define('setup:complete', strict({
    business: strict(business),
    operators: z.array(strict({ name: operatorName })).min(1, 'Add at least one name').max(20),
    preferences: strict(preferences).partial().default({}),
  }), (input) => desktop.completeSetup(input), { open: true });

  define('session:select', strict({ operatorId: id }), (input) => operators.select(input), { open: true });
  define('session:signIn', strict({ operatorId: id, password }), (input) => operators.signIn(input), { open: true });
  define('session:signOut', nothing, () => operators.signOut(), { open: true });
  define('session:recover', strict({ operatorId: id, recoveryCode: line('Enter the recovery code', 40), password }),
    (input) => operators.recover(input), { open: true });

  define('operators:list', nothing, () => operators.list());
  define('operators:create', strict({ name: operatorName }), (input) => operators.create(input));
  define('operators:update', strict({ id, name: operatorName, active: z.boolean() }), (input) => operators.update(input));
  define('operators:setPassword', strict({ id, password, currentPassword: z.string().max(200).default('') }),
    (input) => operators.setPassword(input));
  define('operators:enableSignIn', nothing, () => operators.enableSignIn());
  define('operators:disableSignIn', strict({ password }), (input) => operators.disableSignIn(input));
}
