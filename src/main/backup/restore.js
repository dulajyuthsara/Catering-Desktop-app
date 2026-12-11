import { existsSync } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { formatTimestamp } from '../../shared/dates.js';
import { AppError } from '../domain/errors.js';
import { background } from './background.js';
import { copyFlushed, hashFile, renamePatiently } from './files.js';
import { readSyncedFolderNote } from './folder-note.js';
import { raiseMarker, readMarker } from './marker.js';
import { fileStamp } from './names.js';
import { causeOf, copyMismatch } from './problems.js';
import { settleDatabase } from './records.js';
import { createWorkFolder, makeSafetyCopy, removeWorkFolder } from './safety-copy.js';

const COMPANIONS = ['-wal', '-shm'];

const unchanged = (code, text, details) => new AppError(code, `${text} Nothing was changed.`, details);

/**
 * Says what a backup file is and whether it can be restored. Works on a copy in the
 * temporary folder and changes nothing. A file that cannot be used gives a reason.
 */
export async function inspectBackup(file, { tempDir, migrations, logger = { warn() {} }, work = background }) {
  const folder = await createWorkFolder(tempDir, 'check');
  const describe = ({ manifest, sizeBytes = null, records }, problem = null) => ({
    name: path.basename(file),
    createdAt: manifest?.createdAt ?? null,
    trigger: manifest?.trigger ?? null,
    appVersion: manifest?.appVersion ?? null,
    schemaVersion: manifest?.schemaVersion ?? null,
    figures: records?.figures ?? manifest?.figures ?? null,
    sizeBytes,
    warnings: records?.mismatches ?? [],
    restorable: problem === null,
    code: problem?.code ?? null,
    reason: problem?.message ?? null,
  });
  try {
    return describe(await work.openBackup({ file, target: path.join(folder, 'restored.db'), migrations }));
  } catch (error) {
    if (causeOf(error) === 'DISK_FULL') {
      return describe({}, unchanged('DISK_FULL', 'There is not enough free space on this computer to check the backup. Free some space and try again.'));
    }
    if (error instanceof AppError) return describe(error.details ?? {}, error);
    throw error;
  } finally {
    await removeWorkFolder(folder, logger);
  }
}

/**
 * Replaces the records with a backup (S-09). The live database must be closed.
 *
 * Everything that can go wrong slowly is done first, on copies: checking, the safety copy,
 * migrations, and the numbers and folder that this computer keeps. The records in use change
 * in one rename of a finished file, so a power cut leaves complete old records or complete
 * new ones (RS-03). If a check fails after that, the previous file is put back and opened to
 * prove that it works.
 *
 * @param {(step: string) => any} [options.onStep] called before each step. Tests stop the restore there
 */
export async function restoreBackup({
  file, paths, appVersion, now, logger, operator = null, migrations, work = background, onStep = () => {},
}) {
  const instant = now();
  const folder = await createWorkFolder(paths.tempDir, 'restore');
  const staged = path.join(folder, 'restored.db');
  let swap = null;
  let keepFolder = false;
  try {
    await onStep('verify');
    const { manifest } = await work.openBackup({ file, target: staged, migrations });
    const backup = { name: path.basename(file), ...manifest };

    await onStep('protect');
    const previous = await protectPrevious({ paths, folder, appVersion, instant, migrations, work });

    await onStep('prepare');
    const prepared = await work.prepareRecords({
      file: staged, now: instant.toISOString(), appVersion, operator, backup, migrations,
      backupRows: previous.found.backupRows,
      safetyRow: previous.saved?.row ?? null,
      safetyName: previous.name,
      sequences: knownSequences(previous.found, paths),
      syncedFolder: folderInUse(previous.found, paths),
    });

    swap = previous.saved
      ? swapSoundRecords({ paths, folder, work, figures: previous.found.figures })
      : swapDamagedRecords({ paths, folder, name: previous.name });
    await swap.forward(staged, onStep);
    await onStep('check');
    await work.checkInPlace({ databaseFile: paths.databaseFile, figures: prepared.figures });
    await onStep('finish');

    rememberInvoice({ paths, instant, appVersion, prepared, logger });
    keepFolder = Boolean(previous.saved); // holds the previous file until the next start, beside its safety copy
    logger.info('Restored a backup', { name: backup.name, safetyCopy: previous.name, migrations: prepared.migrations });
    return describeResult({ backup, previous, prepared });
  } catch (error) {
    const failure = explain(error);
    const outcome = swap ? await putBack(swap, logger) : { safe: true, text: 'Nothing was changed.' };
    keepFolder = !outcome.safe;
    if (!outcome.safe) failure.code = 'RESTORE_NOT_UNDONE';
    if (!failure.message.includes(outcome.text)) failure.message += ` ${outcome.text}`;
    logger.error('The restore stopped', { code: failure.code, cause: error.code, details: error.details?.problems, stack: error.stack });
    throw failure;
  } finally {
    if (!keepFolder) await removeWorkFolder(folder, logger);
  }
}

/**
 * Makes the verified safety copy. If the current file is damaged there is nothing to verify,
 * so the swap keeps the raw files under the name chosen here.
 */
async function protectPrevious({ paths, folder, appVersion, instant, migrations, work }) {
  const nothing = { sound: false, figures: null, sequences: {}, syncedFolder: '', backupRows: [] };
  if (!existsSync(paths.databaseFile)) return { found: nothing, saved: null, name: asideName(paths, instant) };
  try {
    const { found, saved } = await makeSafetyCopy({
      databaseFile: paths.databaseFile, backupsDir: paths.backupsDir, folder, appVersion, instant, trigger: 'pre_restore', migrations, work,
    });
    if (saved) settleDatabase(paths.databaseFile);
    return { found, saved, name: saved?.name ?? asideName(paths, instant) };
  } catch (error) {
    if (error.code === 'DATABASE_BUSY') throw error;
    const cause = causeOf(error);
    const failure = unchanged('SAFETY_COPY_FAILED', cause === 'DISK_FULL'
      ? 'There is not enough free space for a safety copy of the current records, so the restore did not start. Free some space and try again.'
      : 'A safety copy of the current records could not be made, so the restore did not start. Try again, and contact TriVista Labs if this message comes back.',
    { reason: cause });
    failure.stack = error.stack;
    throw failure;
  }
}

/** The marker knows the invoice number even when the previous records cannot be read (F-03). */
const knownSequences = ({ sequences }, { markerFile }) => ({
  ...sequences, invoice: Math.max(sequences.invoice ?? 0, readMarker(markerFile)?.highestInvoice ?? 0),
});

/** Sound records are believed, also when they name no folder. Otherwise the note beside the backups helps. */
const folderInUse = ({ sound, syncedFolder }, { backupsDir }) => (
  syncedFolder || (sound ? '' : readSyncedFolderNote(backupsDir)));

/** A free name for the raw files, or null if there are none. The three belong together under one name. */
function asideName({ databaseFile, backupsDir }, instant) {
  const suffixes = ['', ...COMPANIONS].filter((suffix) => existsSync(databaseFile + suffix));
  if (suffixes.length === 0) return null;
  for (let number = 1; ; number += 1) {
    const name = `damaged-records-${fileStamp(instant)}${number === 1 ? '' : `-${number}`}.db`;
    if (!['', ...COMPANIONS].some((suffix) => existsSync(path.join(backupsDir, name + suffix)))) return name;
  }
}

/**
 * The previous file was closed and settled, so it is complete without companions. It is
 * copied first, and then one rename replaces it: at no moment is there no database.
 */
function swapSoundRecords({ paths: { databaseFile }, folder, work, figures }) {
  const kept = path.join(folder, 'previous.db');
  let replaced = false;
  return {
    async forward(staged, onStep) {
      await onStep('copy_previous');
      await copyFlushed(databaseFile, kept);
      if (await hashFile(kept) !== await hashFile(databaseFile)) throw copyMismatch();
      await onStep('replace');
      await renamePatiently(staged, databaseFile);
      replaced = true;
    },
    async back() {
      if (replaced) {
        await clearAway(COMPANIONS.map((companion) => databaseFile + companion), folder);
        await renamePatiently(kept, databaseFile);
      }
      await work.checkInPlace({ databaseFile, figures });
      return 'Your previous records are in use. They were checked, and nothing was lost.';
    },
  };
}

/**
 * The previous files are damaged or incomplete. All that exist move together into the backup
 * folder, the main file first: if the program dies in between, the next start reports missing
 * records and never opens a main file without its `-wal`.
 */
function swapDamagedRecords({ paths: { databaseFile, backupsDir }, folder, name }) {
  const moved = [];
  let replaced = false;
  return {
    async forward(staged, onStep) {
      await mkdir(backupsDir, { recursive: true });
      for (const suffix of ['', ...COMPANIONS]) {
        const from = databaseFile + suffix;
        if (!existsSync(from)) continue;
        await onStep(`set_aside${suffix}`);
        const to = path.join(backupsDir, name + suffix);
        await renamePatiently(from, to);
        moved.push({ from, to, size: (await stat(to)).size });
      }
      await onStep('replace');
      await renamePatiently(staged, databaseFile);
      replaced = true;
    },
    async back() {
      if (replaced) await clearAway([databaseFile, ...COMPANIONS.map((companion) => databaseFile + companion)], folder);
      for (const { from, to, size } of moved.reverse()) {
        await renamePatiently(to, from);
        if ((await stat(from)).size !== size) throw new Error(`${path.basename(from)} changed while it was put back`);
      }
      return 'The files that were there before were put back unchanged.';
    },
  };
}

/** An old `-wal` beside another main file could corrupt it, so these never stay. */
async function clearAway(files, folder) {
  for (const file of files.filter((candidate) => existsSync(candidate))) {
    await renamePatiently(file, path.join(folder, `failed-${path.basename(file)}`));
  }
}

/** Undoes the swap. The text says only what was checked afterwards. */
async function putBack(swap, logger) {
  try {
    return { safe: true, text: await swap.back() };
  } catch (error) {
    logger.error('The previous records could not be put back', { code: error.code, stack: error.stack });
    return {
      safe: false,
      text: 'The previous records could not be put back automatically. They are still on this computer. Do not enter anything new, and contact TriVista Labs.',
    };
  }
}

/** Expected refusals already have a message for staff. The rest is translated, and the log keeps the cause. */
function explain(error) {
  if (error.code === 'RESTORE_CHECK_FAILED') {
    return new AppError('RESTORE_CHECK_FAILED', 'The backup did not pass its check after it was prepared, so it was not used.');
  }
  if (causeOf(error) === 'DISK_FULL') {
    return new AppError('DISK_FULL', 'There is not enough free space to restore the backup. Free some space and try again.');
  }
  if (error instanceof AppError && error.code !== 'COPY_MISMATCH') return error;
  return new AppError('RESTORE_FAILED', 'The restore did not finish. Try again, and contact TriVista Labs if this message comes back.');
}

/** F-03: kept outside the records too. The restored records already have the number, so a failure is only noted. */
function rememberInvoice({ paths, instant, appVersion, prepared, logger }) {
  try {
    raiseMarker(paths.markerFile, { now: instant.toISOString(), appVersion, highestInvoice: prepared.invoiceSequence });
  } catch (error) {
    logger.warn('The marker file was not updated', { code: error.code });
  }
}

function describeResult({ backup, previous, prepared }) {
  const kind = previous.saved ? 'backup' : (previous.name ? 'damaged_files' : 'none');
  const about = {
    backup: 'A safety copy of the previous records is in the backups list.',
    damaged_files: 'The damaged files were kept in the backup folder on this computer.',
    none: '',
  }[kind];
  const warning = prepared.mismatches.length > 0
    ? 'Some totals in this backup do not agree with each other. Contact TriVista Labs before entering new records.' : '';
  return {
    restored: true,
    message: [`The records are now as they were on ${formatTimestamp(backup.createdAt)}. Anything entered after that time is not in them.`, about, warning]
      .filter(Boolean).join(' '),
    backup: {
      name: backup.name, createdAt: backup.createdAt, trigger: backup.trigger, appVersion: backup.appVersion, schemaVersion: backup.schemaVersion,
    },
    migrations: prepared.migrations,
    safetyKind: kind,
    safetyFile: previous.name,
    invoiceSequence: prepared.invoiceSequence,
    figures: { before: previous.found.figures, backup: backup.figures, after: prepared.figures },
    warnings: prepared.mismatches,
  };
}
