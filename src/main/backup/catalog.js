import { randomBytes } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../domain/errors.js';
import { readSyncedFolderNote } from './folder-note.js';
import { parseBackupName } from './names.js';
import { inspectBackup } from './restore.js';

/**
 * The backups that can be chosen, also while the records cannot be opened. The window gets
 * random tokens that live only in memory, so it can never name a file of its own (S-02).
 *
 * @param {{folders: () => {location: 'local'|'synced_folder', folder: string}[]}} options
 */
export function createBackupCatalog({ folders, tempDir, logger, inspectFile = inspectBackup }) {
  const files = new Map();
  const tokens = new Map();

  function addFile(file) {
    const known = tokens.get(file);
    if (known) return known;
    const token = randomBytes(18).toString('base64url');
    tokens.set(file, token);
    files.set(token, file);
    return token;
  }

  function resolve(token) {
    const file = files.get(token);
    if (!file) throw new AppError('NOT_FOUND', 'This backup is not in the list any more. Open the list again and choose it. Nothing was changed.');
    return file;
  }

  async function describe(folder, location, name) {
    const file = path.join(folder, name);
    const { size } = await stat(file);
    const { createdAt, trigger } = parseBackupName(name);
    return { token: addFile(file), name, location, sizeBytes: size, createdAt, trigger };
  }

  /** A missing drive must not hide the backups in the other folder. */
  async function listFolder({ location, folder }) {
    try {
      const names = (await readdir(folder)).filter((name) => parseBackupName(name) !== null);
      const found = await Promise.allSettled(names.map((name) => describe(folder, location, name)));
      return found.filter(({ status }) => status === 'fulfilled').map(({ value }) => value);
    } catch (error) {
      logger.warn('A backup folder could not be read', { location, code: error.code });
      return [];
    }
  }

  return {
    /** Newest first. The names are read here, and the content is checked by `inspect`. */
    async list() {
      const found = (await Promise.all(folders().map(listFolder))).flat();
      return found.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name) || a.location.localeCompare(b.location));
    },
    inspect: (token) => inspectFile(resolve(token), { tempDir, logger }),
    addFile,
    resolve,
  };
}

/** For `createBackupCatalog` when there is no open database to ask. */
export const knownBackupFolders = ({ backupsDir }) => () => {
  const synced = readSyncedFolderNote(backupsDir);
  return [{ location: 'local', folder: backupsDir }, ...(synced ? [{ location: 'synced_folder', folder: synced }] : [])];
};
