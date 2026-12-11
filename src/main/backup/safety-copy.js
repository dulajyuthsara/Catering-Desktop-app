import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { successRow } from './logbook.js';
import { backupName } from './names.js';

/** A private place for unfinished files. The program also empties the parent at each start. */
export async function createWorkFolder(tempDir, purpose) {
  await mkdir(tempDir, { recursive: true });
  return mkdtemp(path.join(tempDir, `${purpose}-`));
}

/** Windows may still hold a file for a moment. What is left is removed at the next start. */
export const removeWorkFolder = (folder, logger) => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  .catch((error) => logger.warn('Temporary backup files were left behind', { code: error.code }));

/**
 * A verified backup of a database that is not served by the backup manager: before a
 * migration (S-04) and before a restore (S-09). `saved` is null if the file is damaged.
 */
export async function makeSafetyCopy({ databaseFile, backupsDir, folder, appVersion, instant, trigger, migrations, work }) {
  const snapshot = path.join(folder, 'current.db');
  const archive = path.join(folder, 'current.zip');
  const found = await work.takeSnapshot({ databaseFile, snapshot, migrations });
  if (!found.sound) return { found, saved: null };
  const createdAt = instant.toISOString();
  const packed = await work.packSnapshot({ snapshot, archive, appVersion, createdAt, trigger, migrations });
  const copy = await work.publish({
    source: archive, folder: backupsDir, name: backupName(instant, trigger), sha256: packed.sha256, createFolder: true,
  });
  // Frees the space before the next step needs it.
  for (const file of [snapshot, archive]) await rm(file, { force: true });
  const row = successRow({
    packed, copy, destination: 'local', folder: backupsDir, message: 'Saved on this computer and checked.', finishedAt: createdAt,
  });
  return { found, saved: { name: copy.name, row } };
}
