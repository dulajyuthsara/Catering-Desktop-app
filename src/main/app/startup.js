import { existsSync, mkdirSync, readdirSync, renameSync, rmdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseBackupName } from '../backup/names.js';
import { createContext } from '../context.js';
import { openDatabase } from '../database/connection.js';
import { checkStructure, keyFigures } from '../database/integrity.js';
import { loadMigrations, migrate, planMigrations } from '../database/migrator.js';
import { AppError } from '../domain/errors.js';
import { createSettingsRepository } from '../repositories/settings.repo.js';

const missing = () => new AppError('DATABASE_MISSING',
  'The file that holds the records is missing. The program did not create an empty one in its place. Restore a backup, or contact TriVista Labs.');

const damaged = () => new AppError('DATABASE_DAMAGED',
  'The file that holds the records did not pass its safety check, so it was not opened. Nothing was changed. Restore a backup, or contact TriVista Labs.');

const unavailable = () => new AppError('DATABASE_UNAVAILABLE',
  'The file that holds the records could not be opened. Another program may be using it, or the disk may be full. Nothing was changed. Wait a minute and try again.');

/** SQLite keeps the newest records in the `-wal` file until they are copied into the main one. */
const companions = (databaseFile) => [databaseFile, `${databaseFile}-wal`, `${databaseFile}-shm`];

/**
 * S-07: proof that this computer had records before. The marker alone is not enough, because
 * whoever deleted the database may have deleted the marker with it.
 */
export function hadRecords({ databaseFile, markerFile, backupsDir }) {
  return existsSync(markerFile)
    || (statSync(`${databaseFile}-wal`, { throwIfNoEntry: false })?.size ?? 0) > 0
    || (existsSync(backupsDir) && readdirSync(backupsDir).some((file) => parseBackupName(file) !== null));
}

/**
 * Opens the records, or explains why not. Never creates an empty database where records
 * existed (S-07), and never migrates without a verified backup (S-04).
 *
 * @returns {Promise<{mode: 'ready', db: object, created: boolean} | {mode: 'recovery', problem: {code: string, message: string}}>}
 */
export async function openRecords(options) {
  try {
    return { mode: 'ready', ...await open(options) };
  } catch (error) {
    const problem = error instanceof AppError ? error : describeFailure(error);
    options.logger.error('The records were not opened', { code: problem.code, cause: error.code, stack: error.stack });
    return { mode: 'recovery', problem: { code: problem.code, message: problem.message } };
  }
}

async function open({ paths, appVersion, clock, logger, engine, startEmpty = false, highestInvoice = 0, migrations = loadMigrations() }) {
  const exists = existsSync(paths.databaseFile);
  const known = !startEmpty && hadRecords(paths);
  if (!exists && known) throw missing();

  const db = openDatabase(paths.databaseFile, { mustExist: exists });
  try {
    if (exists && checkStructure(db, { quick: true }).length > 0) throw damaged();
    const plan = planMigrations(db, migrations);
    const isNew = plan.current === 0;
    // A file cut to nothing is a valid empty database. It must not pass for a first start.
    if (isNew && exists && (known || hasTables(db))) throw damaged();
    if (plan.pending.length > 0) {
      if (!isNew) await backUpFirst({ paths, appVersion, clock, logger, engine });
      upgrade(db, { clock, appVersion, migrations, isNew, highestInvoice });
      logger.info('The database is up to date', { from: plan.current, to: migrations.at(-1).version });
    }
    if (!existsSync(paths.markerFile)) {
      engine.writeMarker(paths.markerFile, { createdAt: clock().toISOString(), appVersion, highestInvoice });
    }
    return { db, created: isNew };
  } catch (error) {
    db.close();
    throw error;
  }
}

const hasTables = (db) => db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table'").get() !== undefined;

async function backUpFirst({ paths, appVersion, clock, logger, engine }) {
  try {
    await engine.backupBeforeMigration({
      databaseFile: paths.databaseFile, backupsDir: paths.backupsDir, tempDir: paths.tempDir, appVersion, now: clock, logger,
    });
  } catch (error) {
    logger.error('The backup before the update failed', { code: error.code, stack: error.stack });
    throw new AppError('BACKUP_BEFORE_UPDATE_FAILED',
      'This new version must prepare the records first, and that needs a backup. The backup could not be made, so nothing was changed. Free some disk space and try again.');
  }
}

/**
 * All pending steps, the check and the log entry are one transaction. If a figure differs
 * afterwards, the file stays exactly as the previous version left it (S-04).
 */
function upgrade(db, { clock, appVersion, migrations, isNew, highestInvoice }) {
  try {
    db.transaction(() => {
      const before = isNew ? null : JSON.stringify(keyFigures(db));
      const { version } = migrate(db, { now: clock, appVersion, migrations });
      if (isNew) {
        // F-03: customers still hold the old invoices, so an empty system must not use their numbers again.
        createSettingsRepository(createContext({ db, clock })).moveSequence('invoice', highestInvoice);
        return;
      }
      const problems = checkStructure(db, { quick: true });
      if (problems.length > 0) throw new Error(`After the update: ${problems.join(', ')}`);
      if (JSON.stringify(keyFigures(db)) !== before) throw new Error('The totals changed during the update');
      createContext({ db, clock }).audit({
        action: 'system.upgraded', entityType: 'settings', entityRef: appVersion,
        summary: `Prepared the records for version ${appVersion}`, after: { databaseVersion: version },
      });
    }).immediate();
  } catch (error) {
    const failure = new AppError('UPDATE_FAILED', isNew
      ? 'The program could not create the file for the records. There were no records yet, so nothing was lost. Free some disk space and try again.'
      : 'The records could not be prepared for this version. They are unchanged, and a backup was made. Install the previous version again, or contact TriVista Labs.');
    failure.stack = error.stack;
    throw failure;
  }
}

function describeFailure(error) {
  const code = String(error.code ?? '');
  if (/^SQLITE_(CORRUPT|NOTADB)/.test(code)) return damaged();
  return unavailable();
}

/**
 * Puts everything that belongs to the old records into a folder of their own, under their
 * original names, so the main file and its `-wal` stay together. Nothing is deleted. The
 * marker moves last: if this is interrupted, the next start still reports missing records.
 */
export function setAside(paths, clock) {
  const stamp = clock().toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '-');
  const folder = path.join(paths.folder, `Old records set aside ${stamp}`);
  const files = [...companions(paths.databaseFile), paths.markerFile].filter((file) => existsSync(file));
  const moved = [];
  mkdirSync(folder);
  try {
    for (const file of files) {
      const target = path.join(folder, path.basename(file));
      renameSync(file, target);
      moved.push([target, file]);
    }
  } catch (error) {
    for (const [target, file] of moved.reverse()) renameSync(target, file);
    rmdirSync(folder);
    throw new AppError('DATABASE_UNAVAILABLE',
      'The old file could not be moved, because another program is using it. Nothing was changed. Restart the computer and try again.',
      { reason: error.code ?? 'UNKNOWN' });
  }
  return folder;
}
