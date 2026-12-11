import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import os from 'node:os';
import { formatTimestamp } from '../../shared/dates.js';
import { createContext } from '../context.js';
import { openDatabase, openReadOnly } from '../database/connection.js';
import { checkReconciliation, checkStructure, keyFigures } from '../database/integrity.js';
import { loadMigrations, migrate } from '../database/migrator.js';
import { AppError } from '../domain/errors.js';
import { createSettingsRepository } from '../repositories/settings.repo.js';
import { describeRecords, invoiceSequence } from './checks.js';
import { insertBackupRow, mergeBackupRows, readBackupRows } from './logbook.js';
import { MAX_SEQUENCE } from './marker.js';

/** Work on database files that the program does not have open. */

const optional = (read, otherwise) => {
  try {
    return read();
  } catch {
    return otherwise; // an older, newer or damaged file. What it cannot tell is left out
  }
};

/** Another program holds the file, or the disk is full. Says nothing about the records in it. */
const isTemporary = (error) => /^SQLITE_(BUSY|LOCKED|FULL|PROTOCOL)/.test(String(error.code));

/**
 * Copies a database that the program does not write to, through SQLite, so that records
 * still in the `-wal` file are included (S-05). It is opened for reading only: if it is
 * damaged, nothing may be written into it. Then `sound` is false and there is no snapshot.
 *
 * Also returns what a restore must not lose: the numbers given out, the synced folder and the
 * list of backups. All are tried on a damaged file too.
 */
export async function takeSnapshot({ databaseFile, snapshot, migrations = loadMigrations() }) {
  const found = { sound: false, figures: null, schemaVersion: 0, sequences: {}, syncedFolder: '', backupRows: [] };
  let db;
  try {
    db = openReadOnly(databaseFile);
    found.sequences = readSequences(db);
    found.syncedFolder = readSyncedFolder(db);
    found.backupRows = optional(() => readBackupRows(db), []);
    const { problems, schemaVersion, figures } = describeRecords(db, migrations);
    Object.assign(found, { sound: problems.length === 0 && schemaVersion > 0, schemaVersion, figures });
  } catch (error) {
    if (!String(error.code).startsWith('SQLITE_') || isTemporary(error)) {
      db?.close();
      throw error;
    }
  }
  try {
    if (found.sound) await db.backup(snapshot);
    return found;
  } finally {
    db?.close();
  }
}

/** The last number given out, by sequence name. */
function readSequences(db) {
  const sequences = optional(() => Object.fromEntries(db.prepare('SELECT name, last_value FROM number_sequences').raw().all()), {});
  return { ...sequences, invoice: Math.max(sequences.invoice ?? 0, optional(() => invoiceSequence(db), 0)) };
}

function readSyncedFolder(db) {
  const folder = optional(() => createSettingsRepository(createContext({ db })).read('backup')?.syncedFolder, '');
  return typeof folder === 'string' ? folder : '';
}

/**
 * Turns an extracted backup into records this program can use: migrations, the newer rows
 * of the backup list, the numbers already given out (F-03), the synced folder of this
 * computer and the activity entry. All of it happens on a copy in the temporary folder. The
 * records in use are not touched yet.
 *
 * @param {Record<string, number>} input.sequences last numbers known on this computer
 * @param {string} input.syncedFolder the folder this computer uses. Empty means this computer has none, and the
 *   backup's folder is dropped (SM-2)
 */
export function prepareRecords({
  file, now, appVersion, operator, backup, sequences, syncedFolder, backupRows, safetyRow, safetyName, migrations = loadMigrations(),
}) {
  const clock = () => new Date(now);
  const db = openDatabase(file);
  try {
    const before = optional(() => keyFigures(db), null);
    const mismatchesBefore = optional(() => checkReconciliation(db), null);
    const { applied, version } = migrate(db, { now: clock, appVersion, migrations });
    const after = keyFigures(db);
    if (!sameFigures(before ?? backup.figures, after)) {
      throw new Error('The totals changed while the backup was prepared for this version');
    }
    const context = createContext({ db, clock, workstation: os.hostname() });
    context.setOperator(operator);
    context.write(() => {
      mergeBackupRows(db, backupRows);
      if (safetyRow) insertBackupRow(db, safetyRow);
      const numbers = raiseSequences(db, sequences);
      const folder = keepSyncedFolder(context, syncedFolder);
      context.audit({
        action: 'system.restored', entityType: 'backup', entityRef: backup.name,
        summary: `Restored the backup of ${formatTimestamp(backup.createdAt)}`,
        before: { ...numbers.before, ...folder.before, databaseVersion: backup.schemaVersion },
        after: { ...numbers.after, ...folder.after, databaseVersion: version, previousRecords: safetyName },
      });
    });
    const records = requireSound(db, mismatchesBefore);
    // One complete file without companions, so a single rename can put it into place.
    if (db.pragma('journal_mode = DELETE', { simple: true }) !== 'delete') throw new Error('The prepared records are not one complete file');
    return { ...records, invoiceSequence: invoiceSequence(db), migrations: applied };
  } finally {
    db.close();
  }
}

/**
 * F-03, and the same for every other number: bookings and trips are on paper that customers
 * hold. Numbers only go up, and a name that this version does not know changes nothing.
 * Returns the invoice number and whatever else was raised, for the activity entry.
 */
function raiseSequences(db, sequences) {
  const read = db.prepare('SELECT name, last_value FROM number_sequences ORDER BY name').raw();
  const raise = db.prepare('UPDATE number_sequences SET last_value = :value WHERE name = :name AND last_value < :value');
  const before = Object.fromEntries(read.all());
  // An invoice in the backup counts even if the sequence beside it was behind.
  const known = { ...sequences, invoice: Math.max(sequences.invoice ?? 0, invoiceSequence(db)) };
  for (const [name, value] of Object.entries(known)) raise.run({ name, value: Math.min(value, MAX_SEQUENCE) });
  const shown = read.all().filter(([name, value]) => name === 'invoice' || value !== before[name]);
  return {
    before: Object.fromEntries(shown.map(([name]) => [`${name}Sequence`, before[name]])),
    after: Object.fromEntries(shown.map(([name, value]) => [`${name}Sequence`, value])),
  };
}

/**
 * The folder describes this computer and not the old records, also when this computer has
 * none yet: a second computer must never write into, or clear, the copies of the first
 * (SM-2). Every other setting comes from the backup.
 */
function keepSyncedFolder(context, syncedFolder) {
  const settings = createSettingsRepository(context);
  const stored = settings.read('backup') ?? {};
  const before = stored.syncedFolder ?? '';
  const own = syncedFolder ?? '';
  if (own === before) return { before: {}, after: {} };
  settings.write('backup', { ...stored, syncedFolder: own }, context.operatorName ?? 'System');
  return { before: { syncedFolder: before }, after: { syncedFolder: own } };
}

/** Compares what both know. A newer version may count more than the one that made the backup. */
function sameFigures(expected, actual) {
  return Object.entries(expected ?? {}).every(([key, value]) => {
    if (typeof value === 'object') return sameFigures(value, actual[key]);
    return !Object.hasOwn(actual, key) || actual[key] === value;
  });
}

/** A total that already disagreed in the backup is reported. A new disagreement stops the restore. */
function requireSound(db, mismatchesBefore) {
  const problems = checkStructure(db);
  const mismatches = checkReconciliation(db);
  const added = mismatchesBefore ? mismatches.filter((mismatch) => !mismatchesBefore.includes(mismatch)) : mismatches;
  if (problems.length > 0 || added.length > 0) {
    throw new AppError('RESTORE_CHECK_FAILED', 'The restored records did not pass their check.', { problems: [...problems, ...added] });
  }
  return { figures: keyFigures(db), mismatches };
}

/** Opens the records where the program will use them, and compares them with what is expected there. */
export function checkInPlace({ databaseFile, figures }) {
  const db = openDatabase(databaseFile);
  try {
    const problems = checkStructure(db);
    if (problems.length === 0 && figures && !sameFigures(figures, keyFigures(db))) problems.push('The totals differ');
    if (problems.length > 0) throw new AppError('RESTORE_CHECK_FAILED', 'The records did not pass their check.', { problems });
  } finally {
    db.close();
  }
}

/**
 * Moves everything from the `-wal` file into the database and closes it, so the database is
 * one complete file. Fails if another program still has it open.
 */
export function settleDatabase(databaseFile) {
  const db = new Database(databaseFile, { fileMustExist: true });
  try {
    const [{ busy }] = db.pragma('wal_checkpoint(TRUNCATE)');
    if (busy) throw inUse();
    if (db.pragma('journal_mode = DELETE', { simple: true }) !== 'delete') throw inUse();
  } catch (error) {
    throw isTemporary(error) ? inUse() : error;
  } finally {
    db.close();
  }
  if (existsSync(`${databaseFile}-wal`)) throw inUse();
}

const inUse = () => new AppError('DATABASE_BUSY',
  'The records are still in use, so the restore did not start. Nothing was changed. Close the program, open it again and try once more.');
