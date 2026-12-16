import { randomBytes } from 'node:crypto';
import os from 'node:os';
import { createContext } from '../context.js';
import { AppError } from '../domain/errors.js';
import { createDriveBackup } from '../drive/index.js';
import { buildRegistry } from '../ipc/index.js';
import { buildRecoveryRegistry } from '../ipc/recovery.ipc.js';
import { createServices } from '../services/index.js';
import { acquireDataLock } from './data-lock.js';
import { createDesktop } from './desktop.js';
import { clearTemp, pathsIn, prepareFolders, resolveDataFolder } from './paths.js';
import { createRecovery } from './recovery.js';
import { openRecords, setAside } from './startup.js';

const STOP_LIMIT_MS = 30_000;

const BUSY = Object.freeze({
  ok: false,
  error: { code: 'BUSY', message: 'The program is opening or closing the records. Wait a moment and try again. Nothing was changed.', details: null },
});

/**
 * Everything behind the window: the folder, the lock, the open database and its services.
 * There is no Electron in here. `host` does what needs a window, and `engine` is the backup
 * code, so the tests run the real start, restore and stop.
 *
 * Mode is `closed`, `ready`, `recovery` or `locked`.
 */
export function createRuntime({ argv, env, appVersion, host, engine, logger, documents, clock = () => new Date(), stopLimitMs = STOP_LIMIT_MS }) {
  let paths = null;
  let lock = null;
  let live = null;
  let state = { mode: 'closed', problem: null };
  let recoveryRegistry = null;
  /** The start, restore or reset that is running now. Closing waits for it. */
  let running = null;
  let ended = false;

  /** Once the lock is held it is kept until the program ends, also during recovery. */
  function takeFolder() {
    if (lock) return;
    const found = pathsIn(resolveDataFolder({ argv, env }));
    prepareFolders(found);
    lock = acquireDataLock(found.lockFile);
    paths = found;
    clearTemp(paths);
    logger.useFolder(paths.logsDir);
  }

  function assemble(db) {
    // The change is already stored, so a problem in here must not be reported as a failed save.
    const afterCommit = () => {
      try {
        backup.noteChange();
        host.send('data-changed');
      } catch (error) {
        logger.error('A saved change was not announced', { code: error.code, stack: error.stack });
      }
    };
    const context = createContext({ db, clock, workstation: os.hostname(), onCommitted: afterCommit });
    const services = createServices(context);
    const backupChanged = () => host.send('backup-changed');
    const drive = host.google
      ? createDriveBackup({ ...host.google, file: paths.driveFile, clock, logger, onChanged: backupChanged }) : null;
    const backup = engine.createBackupManager({
      db, context, services, paths, appVersion, logger, drive, onChanged: backupChanged,
    });
    services.backup = backup;
    services.desktop = createDesktop({ context, services, paths, appVersion, host, documents, logger, restore: runtime.restore });
    const registry = buildRegistry({ services, logger });
    backup.start();
    return { db, context, services, backup, registry };
  }

  async function open(options = {}) {
    try {
      takeFolder();
      const opened = await openRecords({ paths, appVersion, clock, logger, engine, ...options });
      if (opened.mode === 'recovery') return { mode: 'recovery', problem: opened.problem };
      try {
        live = assemble(opened.db);
      } catch (error) {
        opened.db.close();
        throw error;
      }
      logger.info('Started', { appVersion });
      return { mode: 'ready', problem: null };
    } catch (error) {
      if (!(error instanceof AppError)) return { mode: 'recovery', problem: unexpected(error) };
      logger.error('The data folder cannot be used', { code: error.code, cause: error.details?.reason });
      return { mode: error.code === 'DATA_IN_USE' ? 'locked' : 'recovery', problem: { code: error.code, message: error.message } };
    }
  }

  function unexpected(error) {
    const reference = randomBytes(3).toString('hex').toUpperCase();
    logger.error('The program could not start', { reference, code: error.code, stack: error.stack });
    return {
      code: 'UNEXPECTED',
      message: `The program could not open the records. They were not changed. Give TriVista Labs the reference ${reference}.`,
    };
  }

  /** While records are being swapped, every call gets a plain answer instead of a closed database. */
  async function exclusively(work) {
    if (running || ended) throw new AppError(BUSY.error.code, BUSY.error.message);
    running = work();
    try {
      return await running;
    } finally {
      running = null;
    }
  }

  /** Waits for a running backup, but not for ever: a removed USB drive can block for minutes. */
  async function stopBackup() {
    let timer;
    const limit = new Promise((resolve) => { timer = setTimeout(resolve, stopLimitMs, false); });
    try {
      return await Promise.race([live.backup.stop().then(() => true), limit]);
    } catch (error) {
      logger.error('The last backup failed', { code: error.code, stack: error.stack });
      return true;
    } finally {
      clearTimeout(timer);
    }
  }

  function closeRecords() {
    if (!live) return;
    const { db } = live;
    live = null;
    state = { mode: 'closed', problem: null };
    if (!db.open) return;
    try {
      db.pragma('wal_checkpoint(TRUNCATE)');
    } catch (error) {
      // Not a loss: the records stay complete in the -wal file, and the next start reads it.
      logger.warn('The final checkpoint was skipped', { code: error.code });
    }
    db.close();
  }

  const runtime = {
    get mode() { return state.mode; },
    get problem() { return state.problem; },
    get paths() { return paths; },
    /** Null unless the records are open. Ask again after each restore; never keep it. */
    get services() { return live?.services ?? null; },
    get context() { return live?.context ?? null; },

    start: () => exclusively(async () => {
      if (!live) state = await open();
      return state;
    }),

    channels: () => (live ? live.registry : recoveryRegistry).channels(),

    /** Always resolves to `{ ok, data }` or `{ ok, error }`, like the registry. */
    async call(channel, payload) {
      if (running || ended) return BUSY;
      return (live ? live.registry : recoveryRegistry).call(channel, payload);
    },

    /**
     * Section 6 of the architecture: stop, close, restore, open again. If the restore is
     * refused, the same records are opened again and the same person goes on working.
     */
    restore: (file) => exclusively(async () => {
      if (!paths) throw new AppError(state.problem.code, state.problem.message);
      const person = live?.services.operators.current() ?? null;
      if (live && !await stopBackup()) {
        live.backup.start();
        throw new AppError('BACKUP_RUNNING',
          'A backup is still being copied, so the restore did not start. Nothing was changed. Try again in a few minutes.');
      }
      closeRecords();
      try {
        return await engine.restoreBackup({ file, paths, appVersion, now: clock, logger, operator: person?.name ?? null });
      } catch (error) {
        logger.error('The restore did not finish', { code: error.code, stack: error.stack });
        throw error;
      } finally {
        state = await open();
        if (person) continueAs(person);
      }
    }),

    /** The old files are moved, never deleted. Only for records that are missing or damaged (S-07). */
    startEmpty: () => exclusively(async () => {
      if (!['DATABASE_MISSING', 'DATABASE_DAMAGED'].includes(state.problem?.code)) {
        throw new AppError('INVALID_STATE', 'Your records are still there, so the program will not start with an empty system. Nothing was changed.');
      }
      const highestInvoice = engine.readMarker(paths.markerFile)?.highestInvoice ?? 0;
      setAside(paths, clock);
      logger.warn('Started with empty records. The old files were set aside');
      state = await open({ startEmpty: true, highestInvoice });
      return state;
    }),

    /** Normal end. Waits for the last backup, and closes the records in any case. */
    async stop() {
      await running?.catch(() => {}); // already reported to whoever asked for it
      ended = true;
      if (live) await stopBackup();
      runtime.stopNow();
    },

    /** Windows is shutting down, or something failed: no waiting. Saved records are already on disk. */
    stopNow() {
      ended = true;
      try {
        closeRecords();
      } catch (error) {
        logger.error('The records were not closed normally', { code: error.code, stack: error.stack });
      }
      documents.clear();
      lock?.release();
      lock = null;
    },
  };

  /** After a refused restore. With sign-in on, the person signs in again. */
  function continueAs(person) {
    const operators = live?.services.operators;
    if (!operators || operators.signInRequired()) return;
    if (operators.list().some((other) => other.id === person.id && other.name === person.name && other.active)) {
      operators.select({ operatorId: person.id });
    }
  }

  recoveryRegistry = buildRecoveryRegistry({ recovery: createRecovery({ runtime, engine, host, appVersion, clock, logger }), logger });
  return runtime;
}
