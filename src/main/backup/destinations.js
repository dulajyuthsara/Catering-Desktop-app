import { randomBytes } from 'node:crypto';
import { closeSync, openSync, realpathSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';

function isInside(parent, folder) {
  const relative = path.relative(parent, folder);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/**
 * Says whether backups can be copied into a folder. Links are followed, so another name for
 * the data folder is recognised too. Nothing stays in the folder.
 */
export function checkFolder(folder, dataFolder) {
  let real;
  try {
    real = realpathSync.native(folder);
    if (!statSync(real).isDirectory()) throw new Error('Not a folder');
  } catch {
    return { ok: false, message: 'This folder cannot be found. Connect the drive, or choose another folder.' };
  }
  const data = realpathSync.native(dataFolder);
  if (isInside(data, real)) {
    return { ok: false, message: 'This folder already belongs to the program. Choose another folder, so there is a second copy.' };
  }
  // S-06: a program that keeps this folder in step would also copy the live records.
  if (isInside(real, data)) {
    return { ok: false, message: 'This folder contains the records of the program, so it cannot be used for copies. Choose another folder.' };
  }
  const probe = path.join(real, `lakshitha-write-check-${randomBytes(6).toString('hex')}.tmp`);
  try {
    closeSync(openSync(probe, 'wx'));
    rmSync(probe);
  } catch {
    return { ok: false, message: 'The program is not allowed to write in this folder, or the drive is full. Choose another folder.' };
  }
  return { ok: true, message: 'This folder can be used. Backups will be copied into it.' };
}
