import { openDatabase } from '../database/connection.js';
import { AppError } from '../domain/errors.js';
import { background } from './background.js';
import { insertBackupRow } from './logbook.js';
import { createWorkFolder, makeSafetyCopy, removeWorkFolder } from './safety-copy.js';

/**
 * S-04: a migration runs only after this has returned. It throws when no verified copy
 * could be made, and the caller then leaves the records as they are.
 */
export async function backupBeforeMigration({
  databaseFile, backupsDir, tempDir, appVersion, now, logger, migrations, work = background,
}) {
  const folder = await createWorkFolder(tempDir, 'upgrade');
  try {
    const { found, saved } = await makeSafetyCopy({
      databaseFile, backupsDir, folder, appVersion, instant: now(), trigger: 'pre_migration', migrations, work,
    });
    if (!saved) throw new AppError('BACKUP_CHECK_FAILED', 'The records did not pass their check, so no backup was made and nothing was changed.');
    recordCopy(databaseFile, saved.row, logger);
    logger.info('Backup before the update', { name: saved.name, databaseVersion: found.schemaVersion });
    return { name: saved.name };
  } finally {
    await removeWorkFolder(folder, logger);
  }
}

/** The backup is already safe on the disk, so a missing line in the list must not stop the update. */
function recordCopy(databaseFile, row, logger) {
  try {
    const db = openDatabase(databaseFile);
    try {
      insertBackupRow(db, row);
    } finally {
      db.close();
    }
  } catch (error) {
    logger.warn('The backup before the update is not in the list', { code: error.code });
  }
}
