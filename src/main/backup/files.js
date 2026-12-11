import { createHash, randomBytes } from 'node:crypto';
import { closeSync, createReadStream, existsSync, fsyncSync, openSync, renameSync, rmSync, writeSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { AppError } from '../domain/errors.js';
import { numberedName, partialName } from './names.js';
import { copyMismatch } from './problems.js';

const CHUNK = 1024 * 1024;
/** Left free after a copy, because the live records need the disk more than a backup does. */
const RESERVE = 16 * 1024 * 1024;

/** What `publish` needs from the disk. Tests replace single functions to simulate a failure. */
export const realDisk = {
  open: fs.open,
  rename: fs.rename,
  remove: (file) => fs.rm(file, { force: true }),
  exists: existsSync,
  hash: hashFile,
  async freeBytes(folder) {
    try {
      const { bavail, bsize } = await fs.statfs(folder);
      return bavail * bsize;
    } catch {
      return Infinity; // some virtual drives cannot say. A full one still reports it while writing
    }
  },
};

export async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file, { highWaterMark: CHUNK })) hash.update(chunk);
  return hash.digest('hex');
}

export async function writeAll(handle, bytes, position) {
  let done = 0;
  while (done < bytes.length) {
    const { bytesWritten } = await handle.write(bytes, done, bytes.length - done, position + done);
    done += bytesWritten;
  }
}

/** Antivirus and sync programs open new files for a moment, and Windows then refuses the rename. */
export async function renamePatiently(from, to, rename = fs.rename, pauses = [50, 100, 200, 400, 800]) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await rename(from, to);
    } catch (error) {
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt >= pauses.length) throw error;
      await wait(pauses[attempt]);
    }
  }
}

export async function requireSpace(folder, bytes, disk = realDisk) {
  if (await disk.freeBytes(folder) < bytes + RESERVE) throw new AppError('DISK_FULL', 'There is not enough free space.');
}

/**
 * Puts a finished file into a folder so that its final name appears only when the content
 * is complete, flushed and read back identical (BK-05). An existing file is never replaced.
 */
export async function publish({ source, folder, name, sha256, createFolder = false }, disk = realDisk) {
  if (createFolder) await fs.mkdir(folder, { recursive: true });
  if (!disk.exists(folder)) throw new AppError('FOLDER_MISSING', 'The folder cannot be found.');
  const { size } = await fs.stat(source);
  await requireSpace(folder, size, disk);
  const finalName = freeName(folder, name, disk);
  const partial = path.join(folder, partialName(finalName, randomBytes(6).toString('hex')));
  try {
    await copyFlushed(source, partial, disk);
    if (await disk.hash(partial) !== sha256) throw copyMismatch();
    await renamePatiently(partial, path.join(folder, finalName), disk.rename);
  } catch (error) {
    await disk.remove(partial).catch(() => {}); // the drive may be gone. The name can never pass for a backup
    throw error;
  }
  return { name: finalName, sizeBytes: size };
}

function freeName(folder, name, disk) {
  for (let number = 1; number < 10_000; number += 1) {
    const candidate = numberedName(name, number);
    if (!disk.exists(path.join(folder, candidate))) return candidate;
  }
  throw new Error(`No free file name for ${name}`);
}

/** `wx` refuses to write over anything that is already there. */
export async function copyFlushed(source, target, disk = realDisk) {
  const handle = await disk.open(target, 'wx');
  try {
    let position = 0;
    for await (const chunk of createReadStream(source, { highWaterMark: CHUNK })) {
      await writeAll(handle, chunk, position);
      position += chunk.length;
    }
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/** For small files that must never be half written. */
export function writeJsonAtomically(file, value) {
  const draft = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    const handle = openSync(draft, 'wx');
    try {
      writeSync(handle, `${JSON.stringify(value, null, 2)}\n`);
      fsyncSync(handle);
    } finally {
      closeSync(handle);
    }
    renameSync(draft, file);
  } catch (error) {
    rmSync(draft, { force: true });
    throw error;
  }
}
