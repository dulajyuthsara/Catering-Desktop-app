import { existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { formatTimestamp } from '../../shared/dates.js';
import { keyFigures } from '../database/integrity.js';
import { schemaVersion } from '../database/migrator.js';
import { AppError } from '../domain/errors.js';
import { background } from './background.js';
import { createBackupCatalog } from './catalog.js';
import { checkFolder } from './destinations.js';
import { requireSpace } from './files.js';
import { writeSyncedFolderNote } from './folder-note.js';
import { BACKUP_REQUESTED, createLogbook, successRow } from './logbook.js';
import { raiseMarker } from './marker.js';
import { backupName, parseBackupName, TRIGGERS } from './names.js';
import { causeOf, failureMessage, snapshotFailureMessage } from './problems.js';
import { inspectBackup } from './restore.js';
import { createWorkFolder, removeWorkFolder } from './safety-copy.js';
import { dueAtStart, dueBackup, isOlderThanDay, minutesSince } from './schedule.js';

export { backupBeforeMigration } from './pre-migration.js';
export { createBackupCatalog, knownBackupFolders } from './catalog.js';
export { inspectBackup, restoreBackup } from './restore.js';
export { readMarker, writeMarker } from './marker.js';

const TICK_MS = 30_000;
const COPY_RETRY_MINUTES = 15;

/** S-08: these say what was verified here. Only `drive` knows what reached the internet, because Google confirms it. */
const SAVED = {
  local: 'Saved on this computer and checked.',
  synced_folder: 'Copied to the backup folder and checked.',
  chosen_folder: 'Copied to the folder you chose and checked.',
};
const MISMATCH_WARNING = 'Some totals in the records do not agree with each other. The backup was kept. Contact TriVista Labs.';

/**
 * Makes, verifies, copies and schedules backups of the open records (Q28). One backup runs
 * at a time. A failure is reported and recorded, and never stops business work.
 *
 * @param {object|null} [drive] the client's Google Drive (drive/index.js). It keeps its own results.
 */
export function createBackupManager({
  db, context, services, paths, appVersion, logger, drive = null, onChanged = () => {}, work = background, timers = { setInterval, clearInterval },
}) {
  const book = createLogbook(context);
  const rules = () => services.settings.section('backup');
  const catalog = createBackupCatalog({ folders: places, tempDir: paths.tempDir, logger });

  let timer = null;
  /** The run that is going on now. It always resolves. */
  let running = null;
  /** First and last change that no local backup contains yet. */
  let waiting = null;
  /** Changes since the running snapshot began. They may not be in it. */
  let since = null;
  /** The current run only copies an existing backup into the synced folder. */
  let onlyCopying = false;
  let failedAt = null;
  let copyTriedAt = null;
  let knownInvoice = -1;
  let announced = '';

  function places() {
    const { syncedFolder } = rules();
    const local = { location: 'local', folder: paths.backupsDir };
    return syncedFolder ? [local, { location: 'synced_folder', folder: syncedFolder }] : [local];
  }

  function announce() {
    try {
      onChanged();
    } catch (error) {
      logger.error('The backup status was not announced', { stack: error.stack });
    }
  }

  /** F-03: the number must survive the loss of the database, so it is also kept beside it. */
  function rememberInvoice() {
    try {
      const { last_value: highestInvoice } = context.sql("SELECT last_value FROM number_sequences WHERE name = 'invoice'").get();
      if (highestInvoice > knownInvoice) {
        knownInvoice = raiseMarker(paths.markerFile, { now: context.timestamp(), appVersion, highestInvoice });
      }
    } catch (error) {
      logger.warn('The marker file was not updated', { code: error.code });
    }
  }

  const extend = (span, at) => ({ first: span?.first ?? at, last: at });

  function noteChange() {
    const at = context.timestamp();
    const news = waiting === null;
    waiting = extend(waiting, at);
    if (running) since = extend(since, at);
    rememberInvoice();
    if (news) announce();
  }

  /** After a crash or a restore, the records themselves tell what no backup contains. */
  function findWaiting() {
    const now = context.now();
    const last = book.lastSuccess('local', paths.backupsDir);
    if (!last) return book.changesSince('');
    const { createdAt, trigger } = parseBackupName(last.backupName) ?? { createdAt: last.finishedAt, trigger: last.triggerType };
    // A safety copy holds the records from before the restore or update, not these. And a
    // backup from the future means that the clock was wrong, so times prove nothing.
    if (trigger.startsWith('pre_') || new Date(createdAt) > now) return extend(null, now.toISOString());
    return book.changesSince(createdAt);
  }

  // ---- One run ------------------------------------------------------------------------

  function begin(task) {
    running = task().catch((error) => {
      logger.error('The backup stopped unexpectedly', { code: error.code, stack: error.stack });
      failedAt = context.timestamp();
      return { ok: false, trigger: null, name: null, createdAt: null, destinations: [], message: snapshotFailureMessage('BACKUP_FAILED') };
    }).finally(() => {
      running = null;
      onlyCopying = false;
      since = null;
      announce();
    });
    announce();
    return running;
  }

  /** Written before the snapshot, so the backup contains it and does not cause another one. */
  function recordRequest(chosenFolder) {
    try {
      context.write(() => context.audit({
        action: BACKUP_REQUESTED, entityType: 'backup',
        summary: chosenFolder ? 'Asked for a backup copy in another folder' : 'Asked for a backup',
      }));
    } catch (error) {
      logger.warn('The request for a backup was not recorded', { code: error.code }); // a full disk needs the backup even more
    }
  }

  function makeBackup(trigger, chosenFolder = null) {
    if (trigger === 'manual') recordRequest(chosenFolder);
    rememberInvoice(); // again, if a virus scanner held the marker file the first time
    return begin(async () => {
      const instant = context.now();
      const destinations = places().map(({ location, folder }) => ({ destination: location, folder }));
      if (chosenFolder) destinations.push({ destination: 'chosen_folder', folder: chosenFolder });
      const job = { trigger, name: backupName(instant, trigger), packed: null, archive: null, failure: null };
      let folder = null;
      try {
        folder = await createWorkFolder(paths.tempDir, 'backup');
        job.archive = path.join(folder, 'backup.zip');
        job.packed = await snapshot(folder, job.archive, instant, trigger);
      } catch (error) {
        logger.error('The backup could not be made', { trigger, code: error.code, details: error.details, stack: error.stack });
        job.failure = causeOf(error);
      }
      try {
        const results = [];
        // One after the other, the safest first. A failure never stops the next one.
        for (const destination of destinations) results.push(await deliver(destination, job));
        if (job.packed && drive?.status().connected) {
          const name = results[0].ok ? results[0].name : job.name;
          results.push(await drive.send({ source: job.archive, name, sha256: job.packed.sha256, rules: rules() }));
        }
        return settle(job, instant, results);
      } finally {
        if (folder) await removeWorkFolder(folder, logger);
      }
    });
  }

  async function snapshot(folder, archive, instant, trigger) {
    const file = path.join(folder, 'business.db');
    const sizes = await Promise.all([paths.databaseFile, `${paths.databaseFile}-wal`].map((part) => stat(part).then(({ size }) => size, () => 0)));
    await requireSpace(folder, 2 * (sizes[0] + sizes[1]));
    since = null;
    await db.backup(file); // the online backup of SQLite, never a raw copy of the open file (S-05)
    return work.packSnapshot({ snapshot: file, archive, appVersion, createdAt: instant.toISOString(), trigger });
  }

  /** Copies into one folder, records the result, and only after a success removes expired backups there. */
  async function deliver({ destination, folder }, { trigger, name, packed, archive, failure }, { quiet = () => false } = {}) {
    let result;
    let row;
    try {
      if (failure) throw Object.assign(new Error('No snapshot'), { code: failure });
      const copy = await work.publish({ source: archive, folder, name, sha256: packed.sha256, createFolder: destination === 'local' });
      const message = [SAVED[destination], packed.manifest.warnings.length > 0 ? MISMATCH_WARNING : ''].filter(Boolean).join(' ');
      result = { destination, ok: true, name: copy.name, sizeBytes: copy.sizeBytes, code: '', message };
      row = successRow({ packed, copy, destination, folder, message, finishedAt: context.timestamp() });
    } catch (error) {
      const code = failure ?? causeOf(error);
      const message = failure ? snapshotFailureMessage(code) : failureMessage(code, destination);
      if (!failure) logger.error('A backup was not copied', { destination, code, cause: error.code, stack: error.stack });
      result = { destination, ok: false, name, sizeBytes: null, code, message };
      row = {
        backupName: name, triggerType: trigger, destination, folder, status: 'failed', errorCode: code, message,
        appVersion, schemaVersion: packed?.manifest.schemaVersion ?? schemaVersion(db), finishedAt: context.timestamp(),
      };
    }
    if (!quiet(result)) record(row);
    if (result.ok && destination !== 'chosen_folder') await removeExpired(folder, result.name);
    return result;
  }

  function record(row) {
    try {
      book.add(row);
    } catch (error) {
      logger.error('A backup result was not recorded', { destination: row.destination, status: row.status, code: error.code });
    }
  }

  async function removeExpired(folder, justMade) {
    try {
      const { keepRecent, keepDaily, keepWeekly, keepMonthly } = rules();
      const { removed, left } = await work.prune({
        folder, justMade, now: context.timestamp(), keepRecent, keepDaily, keepWeekly, keepMonthly,
      });
      if (removed.length + left.length > 0) logger.info('Removed expired backups', { removed: removed.length, left });
    } catch (error) {
      logger.warn('Expired backups were not removed', { code: error.code });
    }
  }

  function settle({ trigger }, instant, results) {
    const local = results.find(({ destination }) => destination === 'local');
    if (local.ok) {
      waiting = since;
      failedAt = null;
    } else failedAt = context.timestamp();
    copyTriedAt = context.timestamp();
    return {
      ok: local.ok,
      trigger,
      name: local.ok ? local.name : null,
      createdAt: instant.toISOString(),
      sizeBytes: local.sizeBytes,
      destinations: results,
      message: summarize(results),
    };
  }

  function summarize(results) {
    const texts = [...new Set(results.map(({ message }) => message))];
    const [local] = results;
    if (local.ok) {
      const incomplete = results.some(({ ok }) => !ok);
      return [...texts, incomplete ? 'The backup on this computer is safe.' : ''].filter(Boolean).join(' ');
    }
    return [...texts, results.some(({ ok }) => ok) ? '' : lastGoodBackup()].filter(Boolean).join(' ');
  }

  function lastGoodBackup() {
    const last = book.lastSuccess('local', paths.backupsDir);
    return last ? `The last good backup is from ${formatTimestamp(last.finishedAt)}.` : 'There is no good backup yet.';
  }

  // ---- A folder that was away ------------------------------------------------------------

  /** The newest local backup, if the synced folder failed the last time and it is time to try again. */
  function missedCopy(now) {
    const synced = places()[1];
    if (!synced) return null;
    const failure = book.lastFailure('synced_folder', synced.folder);
    const success = book.lastSuccess('synced_folder', synced.folder);
    const local = book.lastSuccess('local', paths.backupsDir);
    if (!failure || !local || (success && success.id > failure.id)) return null;
    if (success?.sha256 === local.sha256) return null; // no newer backup exists: making it failed, not the copy
    if (minutesSince(copyTriedAt ?? failure.finishedAt, now) < COPY_RETRY_MINUTES) return null;
    return { folder: synced.folder, local, failure };
  }

  /** The same verified file is copied again. The same failure again is not written down twice. */
  function retryCopy({ folder, local, failure }) {
    onlyCopying = true;
    return begin(async () => {
      const manifest = { trigger: local.triggerType, appVersion: local.appVersion, schemaVersion: local.schemaVersion, warnings: [] };
      const result = await deliver({ destination: 'synced_folder', folder }, {
        trigger: local.triggerType, name: local.backupName, failure: null,
        archive: path.join(paths.backupsDir, local.backupName), packed: { sha256: local.sha256, manifest },
      }, { quiet: ({ ok, code }) => !ok && code === failure.errorCode });
      copyTriedAt = context.timestamp();
      return { ok: result.ok, trigger: local.triggerType, name: local.backupName, createdAt: null, destinations: [result], message: result.message };
    });
  }

  /** The newest backup of these records, if it is still on this computer. A safety copy holds older records. */
  function newestLocal() {
    const local = book.lastSuccess('local', paths.backupsDir);
    if (!local || local.triggerType.startsWith('pre_')) return null;
    const source = path.join(paths.backupsDir, local.backupName);
    return existsSync(source) ? { source, name: local.backupName, sha256: local.sha256, trigger: local.triggerType } : null;
  }

  /** After the internet was away, or the program closed before the copy was finished. */
  function sendMissed({ trigger, ...backup }) {
    onlyCopying = true;
    return begin(async () => {
      const result = await drive.send({ ...backup, rules: rules() });
      return { ok: result.ok, trigger, name: backup.name, createdAt: null, destinations: [result], message: result.message };
    });
  }

  // ---- Schedule --------------------------------------------------------------------------

  function tick() {
    if (running || !db.open) return;
    try {
      const now = context.now();
      const trigger = dueBackup({ now, waiting, failedAt }, rules());
      const missed = trigger ? null : missedCopy(now);
      if (trigger) makeBackup(trigger);
      else if (missed) retryCopy(missed);
      else {
        const newest = drive?.status().connected ? newestLocal() : null;
        if (newest && drive.isDue(newest.sha256, now)) sendMissed(newest);
        else announceAttention();
      }
    } catch (error) {
      logger.error('The backup schedule was interrupted', { code: error.code, stack: error.stack });
    }
  }

  /** Time alone can turn a good status into a warning. */
  function announceAttention() {
    const code = manager.status().attention?.code ?? '';
    if (code !== announced) announce();
    announced = code;
  }

  // ---- Status ----------------------------------------------------------------------------

  function describePlace(destination, folder) {
    const success = book.lastSuccess(destination, folder);
    const failure = book.lastFailure(destination, folder);
    return {
      lastSuccess: success && {
        name: success.backupName, trigger: success.triggerType, finishedAt: success.finishedAt, sizeBytes: success.sizeBytes, message: success.message,
      },
      lastFailure: failure && { finishedAt: failure.finishedAt, code: failure.errorCode, message: failure.message },
      failing: Boolean(failure) && failure.id > (success?.id ?? 0),
    };
  }

  function findAttention(local, synced, now) {
    const danger = (code, message) => ({ level: 'danger', code, message });
    const warning = (code, message) => ({ level: 'warning', code, message });
    if (local.failing) return danger('LAST_BACKUP_FAILED', `${local.lastFailure.message} ${lastGoodBackup()}`);
    if (!local.lastSuccess) return danger('NO_BACKUP', 'There is no backup yet. Press "Back up now" to make the first one.');
    if (!existsSync(path.join(paths.backupsDir, local.lastSuccess.name))) {
      return danger('BACKUP_FILE_MISSING', 'The last backup file was moved or deleted from this computer. Press "Back up now" to make a new one.');
    }
    if (waiting && isOlderThanDay(local.lastSuccess.finishedAt, now)) {
      return danger('BACKUP_OLD', `There are new records, but no backup in the last 24 hours. ${lastGoodBackup()}`);
    }
    if (!synced && !drive?.status().connected) {
      return warning('NO_SECOND_COPY', 'Backups are only on this computer. If it is stolen or breaks, they are lost with it. Connect Google Drive or choose a backup folder in Settings.');
    }
    if (synced?.failing) return warning('COPY_FAILED', `${synced.lastFailure.message} The backup on this computer is safe. The program tries again by itself.`);
    return drive?.attention(now) ?? null;
  }

  const manager = {
    start() {
      if (timer) return;
      drive?.start();
      const now = context.now();
      waiting ??= findWaiting();
      rememberInvoice();
      rememberFolder(rules().syncedFolder);
      timer = timers.setInterval(tick, TICK_MS);
      timer?.unref?.();
      const lastSuccessAt = book.lastSuccess('local', paths.backupsDir)?.finishedAt ?? null;
      if (!running && dueAtStart({ now, waiting, lastSuccessAt }, rules())) makeBackup('startup');
    },

    /** Ends the schedule, waits for the running backup, and saves what is still waiting. */
    async stop() {
      if (timer) timers.clearInterval(timer);
      timer = null;
      drive?.stop();
      while (running) await running;
      if (waiting) await makeBackup('shutdown');
    },

    noteChange,

    /**
     * Simultaneous calls share one run. A person who asks while one is running gets a new one
     * only if something changed after that snapshot began.
     */
    async run(trigger) {
      if (!TRIGGERS.includes(trigger)) throw new Error(`Unknown backup trigger: ${trigger}`);
      if (!running) return makeBackup(trigger);
      const noBackup = onlyCopying;
      const result = await running;
      if (!noBackup && (trigger !== 'manual' || (result.ok && !waiting))) return result;
      return running ?? makeBackup(trigger);
    },

    status() {
      const { syncedFolder, dailyTime } = rules();
      const local = describePlace('local', paths.backupsDir);
      const synced = syncedFolder ? { folder: syncedFolder, ...describePlace('synced_folder', syncedFolder) } : null;
      return {
        running: running !== null,
        changesWaiting: waiting !== null,
        dailyTime,
        local,
        synced,
        drive: drive?.status() ?? null,
        attention: findAttention(local, synced, context.now()),
      };
    },

    history: (filter) => book.list(filter),
    available: () => catalog.list(),

    /** A fresh backup on this computer, with one more copy in a folder such as a USB drive. */
    async copyTo(folder) {
      requireUsable(folder);
      while (running) await running;
      return makeBackup('manual', folder);
    },

    checkFolder: (folder) => checkFolder(folder, path.dirname(paths.databaseFile)),

    setSyncedFolder(folder) {
      if (folder !== '') requireUsable(folder);
      services.settings.update('backup', { syncedFolder: folder }, {
        summary: folder ? 'Chose the folder for backup copies' : 'Stopped copying backups to a folder',
      });
      rememberFolder(folder);
      copyTriedAt = null;
      announce();
      return manager.status();
    },

    /** Connects, and makes a backup at once, so staff see that it works. Null when staff cancelled. */
    async connectDrive({ email }) {
      context.requireOperator();
      if (!drive) throw new AppError('DRIVE_NOT_PREPARED', 'This copy of the program is not prepared for Google Drive. Contact TriVista Labs.');
      const account = await drive.connect({ email });
      if (!account || !db.open) return null;
      noteDrive(`Connected Google Drive for backups (${account})`);
      return manager.run('manual');
    },
    cancelDrive: () => drive?.cancel(),
    async disconnectDrive() {
      context.requireOperator();
      await drive?.disconnect();
      if (db.open) noteDrive('Disconnected Google Drive from the backups');
      return manager.status();
    },

    /** The same totals that every backup carries, so a restore can be compared like with like. */
    currentFigures: () => keyFigures(db),
    inspect: (file) => inspectBackup(file, { tempDir: paths.tempDir, logger, work }),
    remember: (file) => catalog.addFile(file),
    resolve: (token) => catalog.resolve(token),
  };

  function noteDrive(summary) {
    context.write(() => context.audit({ action: 'settings.changed', entityType: 'settings', entityRef: 'backup', summary }));
  }

  function requireUsable(folder) {
    const { ok, message } = manager.checkFolder(folder);
    if (!ok) throw new AppError('FOLDER_UNUSABLE', message);
  }

  function rememberFolder(folder) {
    try {
      writeSyncedFolderNote(paths.backupsDir, folder);
    } catch (error) {
      logger.warn('The synced folder was not noted for recovery', { code: error.code });
    }
  }

  return manager;
}
