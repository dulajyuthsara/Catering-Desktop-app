import Database from 'better-sqlite3';
import { AppError } from '../domain/errors.js';

/**
 * Keeps every held lock reachable. Without this, a caller that drops the returned object loses
 * the lock as soon as the garbage collector closes the database, and nobody would notice.
 */
const held = new Set();

/**
 * Stops a second signed-in Windows user from opening the same records (ADR 0005). The
 * single-instance lock of Electron only works inside one Windows session.
 *
 * An open EXCLUSIVE transaction is a lock held by Windows itself, so it disappears with the
 * process. A crash or a power cut can never leave the program locked out.
 */
export function acquireDataLock(lockFile) {
  let holder;
  try {
    holder = new Database(lockFile, { timeout: 0 });
    holder.exec('BEGIN EXCLUSIVE');
  } catch (error) {
    holder?.close();
    if (String(error.code).startsWith('SQLITE_BUSY')) {
      throw new AppError('DATA_IN_USE',
        'The program is already open in another Windows account on this computer. Ask that person to close it, then try again. Your records are safe.');
    }
    throw new AppError('DATA_FOLDER_UNUSABLE',
      'This Windows account is not allowed to use the folder that holds the records. Nothing was changed. Sign in with the account you normally use, or contact TriVista Labs.',
      { reason: error.code ?? 'UNKNOWN' });
  }
  held.add(holder);
  return {
    release() {
      held.delete(holder);
      if (holder.open) holder.close();
    },
  };
}
