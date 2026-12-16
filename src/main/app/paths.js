import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { AppError } from '../domain/errors.js';

/**
 * Part of the program's identity. Changing it would hide the client's records after an upgrade (S-10).
 * build/installer.nsh makes this folder and opens it to every Windows account, so it names it too.
 */
const FOLDER_NAME = 'Lakshitha Catering';
const OVERRIDE = '--data-dir=';

/** OneDrive tells every program where its folders are. */
const ONEDRIVE_VARIABLES = ['OneDrive', 'OneDriveConsumer', 'OneDriveCommercial'];
const SYNCED_NAMES = /^(onedrive( ?- ?.+)?|google ?drive|my drive|shared drives|dropbox( \(.+\))?|icloud ?drive|box( sync)?|pcloud ?drive|mega(sync)?|nextcloud|syncthing)$/i;
/** Entries these programs leave in the top folder they keep in step, even when it was renamed. */
const SYNCED_ENTRIES = ['.dropbox', '.tmp.drivedownload', '.tmp.driveupload', '.849C9593-D756-4E56-8D6E-42412F2A707B', '.stfolder'];

/** The folder given for development and testing, or null. */
export function overrideFolder(argv) {
  const option = argv.find((argument) => argument.startsWith(OVERRIDE));
  return option === undefined ? null : option.slice(OVERRIDE.length).trim();
}

/**
 * The only place that decides where the records are (ADR 0005, PC-25). There is no second
 * choice: using another folder would show staff an empty system while their records are safe
 * somewhere else.
 */
export function resolveDataFolder({ argv = [], env = {} } = {}) {
  const override = overrideFolder(argv);
  const programData = env.ProgramData ?? env.PROGRAMDATA;
  if (override === '' || (override === null && !programData)) {
    throw new AppError('DATA_FOLDER_UNKNOWN',
      'The program could not find out where the records are kept. Nothing was changed. Restart the computer, and contact TriVista Labs if this message comes back.');
  }
  const folder = override === null ? path.join(programData, FOLDER_NAME) : path.resolve(override);
  const real = realLocation(folder);
  if (isNetworkPath(folder) || isNetworkPath(real)) {
    throw new AppError('DATA_FOLDER_NETWORK',
      'The records must be kept on this computer, not on a network drive. Nothing was changed. Contact TriVista Labs.');
  }
  if (isSynced(folder, env) || isSynced(real, env)) {
    throw new AppError('DATA_FOLDER_SYNCED',
      'The records are in a folder that OneDrive, Google Drive or a similar program copies to the internet. That can damage them, so they were not opened. Nothing was changed. Contact TriVista Labs to move the folder.');
  }
  return folder;
}

const isNetworkPath = (folder) => /^[\\/]{2}(?![.?][\\/])|^\\\\\?\\UNC\\/i.test(folder);

/** Follows junctions and links in the part of the path that already exists. */
function realLocation(folder) {
  const missing = [];
  let current = folder;
  while (!existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) return folder;
    missing.unshift(path.basename(current));
    current = parent;
  }
  return path.join(realpathSync.native(current), ...missing);
}

const contains = (parent, folder) => {
  const relative = path.relative(parent, folder);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

/** S-06. Looks at the folder and at everything above it. */
function isSynced(folder, env = {}) {
  if (ONEDRIVE_VARIABLES.some((name) => env[name] && contains(env[name], folder))) return true;
  for (let current = folder; ; current = path.dirname(current)) {
    if (SYNCED_NAMES.test(path.basename(current))) return true;
    if (SYNCED_ENTRIES.some((entry) => existsSync(path.join(current, entry)))) return true;
    if (path.dirname(current) === current) return false;
  }
}

export function pathsIn(folder) {
  return {
    folder,
    databaseFile: path.join(folder, 'business.db'),
    markerFile: path.join(folder, 'installation.json'),
    lockFile: path.join(folder, 'instance.lock.db'),
    driveFile: path.join(folder, 'google-drive.json'),
    backupsDir: path.join(folder, 'backups'),
    logsDir: path.join(folder, 'logs'),
    tempDir: path.join(folder, 'temp'),
  };
}

/** Creates the folders and proves that this Windows account may write in them. */
export function prepareFolders(paths) {
  const probe = path.join(paths.tempDir, `write-check-${process.pid}`);
  try {
    for (const folder of [paths.folder, paths.backupsDir, paths.logsDir, paths.tempDir]) mkdirSync(folder, { recursive: true });
    writeFileSync(probe, '');
    rmSync(probe);
  } catch (error) {
    throw new AppError('DATA_FOLDER_UNUSABLE',
      'This Windows account is not allowed to use the folder that holds the records, or the disk is full. Nothing was changed. Sign in with the account you normally use, or contact TriVista Labs.',
      { reason: error.code ?? 'UNKNOWN' });
  }
}

/** Only after the data lock is held: another running copy may be using these files. */
export function clearTemp(paths) {
  rmSync(paths.tempDir, { recursive: true, force: true, maxRetries: 3 });
  mkdirSync(paths.tempDir, { recursive: true });
}
