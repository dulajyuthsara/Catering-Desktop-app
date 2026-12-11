import { randomBytes } from 'node:crypto';
import { open, rm } from 'node:fs/promises';
import path from 'node:path';
import { renamePatiently } from '../backup/files.js';
import { AppError } from '../domain/errors.js';

const REASONS = {
  ENOSPC: 'The disk is full. Make some space, or choose another place.',
  EPERM: 'The file is open in another program, or Windows does not let you save there. Close it, or choose another name or folder.',
};
REASONS.EBUSY = REASONS.EPERM;
REASONS.EACCES = REASONS.EPERM;

/**
 * Writes a report or document where staff chose to keep it. The complete file appears under
 * its name or the old one stays: a half-written Excel file would look like lost records.
 */
export async function saveExport(file, bytes, { recordsFolder }) {
  const fromRecords = path.relative(recordsFolder, file);
  if (!fromRecords.startsWith('..') && !path.isAbsolute(fromRecords)) {
    throw new AppError('VALIDATION', 'This folder belongs to the program. Choose another one, such as Documents. Nothing was saved.');
  }
  const part = path.join(path.dirname(file), `~${randomBytes(6).toString('hex')}.part`);
  try {
    const handle = await open(part, 'wx');
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renamePatiently(part, file);
  } catch (error) {
    await rm(part, { force: true }).catch(() => {}); // the first problem is the one to report
    throw new AppError('FILE_NOT_SAVED',
      `The file was not saved. ${REASONS[error.code] ?? 'Windows could not write to this place. Choose another folder.'} Your records are safe.`,
      { reason: error.code ?? null });
  }
}
