import { AppError } from '../domain/errors.js';

/**
 * Plain words for everything that can go wrong with a backup. Each message says what
 * happened and what to do. Whether the records are safe is added by the caller, who knows.
 */

export const damagedBackup = (reason) => new AppError('BACKUP_DAMAGED',
  'This backup file is damaged and cannot be used. Nothing was changed. Choose another backup.', { reason });

export const notABackup = (reason) => new AppError('NOT_A_BACKUP',
  'This is not a backup made by this program. Nothing was changed. Choose another file.', { reason });

export const newerBackup = (details) => new AppError('DATABASE_NEWER',
  'This backup was made by a newer version of the program. Install the newer version first. Nothing was changed.', details);

export const unreadableBackup = (error) => new AppError('BACKUP_UNREADABLE',
  'This backup file could not be read. If it is on a USB drive, connect the drive again. If it is in a OneDrive or Google Drive folder, connect to the internet so that the file can be fetched. Nothing was changed.',
  { reason: error.code ?? 'UNKNOWN' });

export const copyMismatch = () => new AppError('COPY_MISMATCH', 'The copy was not identical to the backup.');

const DAMAGE = /^SQLITE_(CORRUPT|NOTADB|FORMAT|SCHEMA)/;
/** SQLite says that the file itself is bad, not that it is busy or that the disk is full. */
export const isDamage = (error) => DAMAGE.test(String(error?.code));

const CAUSES = [
  ['DISK_FULL', ['ENOSPC', 'EDQUOT', 'SQLITE_FULL', 'DISK_FULL']],
  ['FOLDER_MISSING', ['ENOENT', 'ENOTDIR', 'ENODEV', 'ENXIO', 'ENETUNREACH', 'EHOSTUNREACH', 'FOLDER_MISSING']],
  ['FOLDER_READ_ONLY', ['EACCES', 'EPERM', 'EROFS', 'SQLITE_READONLY']],
  ['COPY_MISMATCH', ['COPY_MISMATCH']],
  ['BACKUP_CHECK_FAILED', ['BACKUP_CHECK_FAILED', 'SQLITE_CORRUPT', 'SQLITE_NOTADB', 'BACKUP_DAMAGED']],
];

export function causeOf(error) {
  const code = String(error?.code ?? '');
  return CAUSES.find(([, codes]) => codes.some((known) => code === known || code.startsWith(`${known}_`)))?.[0] ?? 'BACKUP_FAILED';
}

const PLACES = { local: 'the backup folder on this computer', synced_folder: 'the backup folder', chosen_folder: 'the folder you chose' };

const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** The backup itself could not be made, so no destination is to blame. */
export function snapshotFailureMessage(code) {
  if (code === 'DISK_FULL') return 'There is not enough free space on this computer to make a backup. Free some space and try again.';
  if (code === 'BACKUP_CHECK_FAILED') {
    return 'The backup did not pass its safety check, so it was not kept. Older backups were not touched. Contact TriVista Labs today.';
  }
  return 'The backup could not be made. Try again, and contact TriVista Labs if this message comes back.';
}

export function failureMessage(code, destination) {
  const place = PLACES[destination];
  switch (code) {
    case 'DISK_FULL':
      return `There is not enough free space for ${place}, so the backup was not saved there. Free some space.`;
    case 'FOLDER_MISSING':
      return destination === 'local'
        ? 'The backup folder on this computer cannot be used, so the backup was not saved there. Contact TriVista Labs.'
        : `${capital(place)} cannot be found, so the backup was not copied there. Connect the drive, or choose the folder again.`;
    case 'FOLDER_READ_ONLY':
      return `The program is not allowed to write in ${place}, so the backup was not saved there. Choose another folder, or check its permissions.`;
    case 'COPY_MISMATCH':
      return `The copy in ${place} did not match the backup, so it was removed. The drive may be failing.`;
    default:
      return `The backup could not be saved in ${place}. Try again, and contact TriVista Labs if this message comes back.`;
  }
}
